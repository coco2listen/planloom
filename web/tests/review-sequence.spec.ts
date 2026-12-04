import { clearLegacyTaskAttribution, withFixtureGoal } from './goal-detail-fixture'
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { expect, type APIResponse, type Page } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';
import { componentEvidence } from './visual-evidence';
import type { TaskDetail } from '../src/features/task/types/task';

test.use({ initialClock: '2026-11-12T04:00:00Z' });

async function data(response: APIResponse) {
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${await response.text()}`);
  return (await response.json()).data;
}

async function projectError(response: APIResponse) {
  const problem = await response.json();
  return [response.status(), problem.code, problem.versionConflict?.currentVersion ?? null];
}

async function reviewFixture(page: Page, service: { url: string; workspace: string; mcpToken: () => Promise<string> },
  beforeComplete?: (taskId: string) => Promise<void>) {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00');
  const url = service.url + '/api/';
  const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const post = (path: string, body: object, headers: Record<string, string> = web, key = randomUUID()) =>
    page.request.post(url + path, { data: body, headers: { ...headers, 'Idempotency-Key': key } });
  const ownedTask = withFixtureGoal(page, service);
  const task = await data(await post('tasks', await ownedTask({
    name: 'MySQL 索引原理', needsReview: true, completionCriteria: '独立讲清索引原理',
    executionScope: 'B+ 树与复合索引',
  }), mcp));
  await beforeComplete?.(task.taskId);
  const path = 'tasks/' + task.taskId;
  const detail = async (headers: Record<string, string> = web) =>
    data(await page.request.get(url + path, { headers })) as Promise<TaskDetail>;
  const preview = await data(await post(path + '/complete/preview', { baseVersion: 0 }));
  const completed = await data(await post(path + '/complete', { baseVersion: 0, previewBasis: preview.previewBasis }));
  const sequence = 'review-sequences/' + completed.reviewSequenceId;
  const patch = (body: object, headers: Record<string, string> = web) =>
    page.request.patch(url + sequence + '/intervals', { data: body, headers: { ...headers, 'Idempotency-Key': randomUUID() } });
  return { taskId: task.taskId as string, sequenceId: completed.reviewSequenceId as string, path, sequence,
    detail, post, patch, web, mcp };
}

test('复习序列修改按同一版本串行，Web 读回轮次且 MCP 只读', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z');
  const { path, sequence, detail, post, patch, web, mcp } = await reviewFixture(page, service);
  const project = async (headers?: Record<string, string>) => {
    const { review } = await detail(headers);
    const { reviewSequenceId, ...value } = review.sequences[0];
    return value;
  };
  const key = randomUUID();
  const paused = await post(sequence + '/pause', { baseVersion: 0 }, web, key);
  const replay = await post(sequence + '/pause', { baseVersion: 0 }, web, key);
  const pausedRead = await project();
  const repeatPause = await projectError(await post(sequence + '/pause', { baseVersion: 1 }));
  const adjusted = await patch({ baseVersion: 1, intervals: [{ round: 1, days: 8 }, { round: 3, days: 12 }] });
  const staleIntervals = await patch({ baseVersion: 1, intervals: [{ round: 1, days: 9 }, { round: 2, days: 4 }] });
  const conflict = (await staleIntervals.json()).versionConflict;
  const staleFields = conflict?.fields.map((field: {
    field: string; currentValue: { integer: number }; proposedValue: { integer: number }; lastChange: { channel: string };
  }) => [field.field, field.currentValue.integer, field.proposedValue.integer, field.lastChange.channel]);
  const stale = await projectError(await post(sequence + '/resume', { baseVersion: 1 }));
  const resumed = await post(sequence + '/resume', { baseVersion: 2 });
  const repeatResume = await projectError(await post(sequence + '/resume', { baseVersion: 3 }));
  const channelErrors = [
    await projectError(await post(sequence + '/pause', { baseVersion: 3 }, mcp)),
    await projectError(await post(sequence + '/resume', { baseVersion: 3 }, mcp)),
    await projectError(await patch({ baseVersion: 3, intervals: [{ round: 1, days: 4 }] }, mcp)),
  ];
  const active = await project();
  const readByMcp = await project(mcp);
  const preview = await data(await post(path + '/undo-completion/preview', { baseVersion: 1 }));
  await data(await post(path + '/undo-completion', { baseVersion: 1, previewBasis: preview.previewBasis }));
  const voided = await project();
  const voidedWrites = [
    await projectError(await post(sequence + '/pause', { baseVersion: 4 })),
    await projectError(await post(sequence + '/resume', { baseVersion: 4 })),
    await projectError(await patch({ baseVersion: 4, intervals: [{ round: 1, days: 4 }] })),
  ];
  const afterVoidWrites = await project();
  expect(JSON.stringify({
    statuses: [paused.status(), replay.status(), adjusted.status(), resumed.status()],
    replayedVersion: (await replay.json()).data?.version,
    paused: [pausedRead.status, pausedRead.version, pausedRead.allowedActions],
    repeatPause, staleIntervals: [staleIntervals.status(), conflict?.currentVersion, staleFields], stale, repeatResume, channelErrors, active, readByMcp,
    voided: [voided.status, voided.version, voided.voidedAt, voided.allowedActions],
    voidedWrites, afterVoidWrites: [afterVoidWrites.status, afterVoidWrites.version],
  }, null, 2) + '\n').toMatchSnapshot('review-sequence-http.json');
});

// 达标写入由 09 交付，此处只准备包含有效达标事实的序列，后续读写全部使用打包 JAR。
function seedPasses(database: string, taskId: string, sequenceId: string, dates: string[], firstRound = 1, version = dates.length) {
  const db = new DatabaseSync(database);
  try {
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;');
    const latest = db.prepare('SELECT business_date AS date FROM business_day ORDER BY business_date DESC LIMIT 1')
      .get() as { date: string };
    const oneDay = 86_400_000;
    const startOf = (date: string) => Date.parse(date + 'T04:00:00+08:00');
    const lastPass = startOf(dates.at(-1)!);
    const addDate = db.prepare(`INSERT INTO business_day
      (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
      SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting ORDER BY effective_from_date DESC LIMIT 1`);
    for (let start = startOf(latest.date) + oneDay; start <= lastPass; start += oneDay) {
      const date = new Date(start + 8 * 3_600_000).toISOString().slice(0, 10);
      addDate.run(date, start, start + oneDay);
    }
    for (const [index, date] of dates.entries()) {
      const round = index + firstRound;
      const confirmedAt = Date.parse(date + 'T14:00:00+08:00');
      db.prepare(`INSERT INTO unplanned_activity
        (id, business_date, name, activity_tag_id, task_id, is_review, review_sequence_id, review_round, created_at, updated_at)
        SELECT ?, ?, '回顾索引原理', id, ?, 1, ?, ?, ?, ? FROM activity_tag WHERE builtin_code = 'STUDY'`)
        .run(round, date, BigInt(taskId), BigInt(sequenceId), round, confirmedAt, confirmedAt);
      db.prepare("INSERT INTO operation_record VALUES (?, 'WEB', NULL, 'CONFIRM_REVIEW_PASS', ?)").run(round, confirmedAt);
      db.prepare(`INSERT INTO review_pass
        (id, review_sequence_id, round_no, unplanned_activity_id, completion_business_date, confirmed_at, operation_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(round, BigInt(sequenceId), round, round, date, confirmedAt, round);
    }
    db.prepare('UPDATE review_sequence SET status = ?, version = ? WHERE id = ?')
      .run(dates.length + firstRound === 6 ? 'ENDED' : 'ACTIVE', version, BigInt(sequenceId));
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
}

test('已达标轮次拒绝改间隔且整笔回滚，已结束轮次保留历史', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z');
  const { taskId, sequenceId, sequence, detail, post, patch } = await reviewFixture(page, service);
  const db = (await service.readWorkspace()).database.path;
  const dates = ['2026-11-21', '2026-11-25', '2026-12-04', '2026-12-18', '2027-01-17'];
  await service.setClock('2027-01-20T04:00:00Z');
  seedPasses(db, taskId, sequenceId, dates.slice(0, 1));
  const locked = await patch({ baseVersion: 1, intervals: [{ round: 2, days: 4 }, { round: 1, days: 9 }] });
  const lockedProblem = await locked.json();
  const projection = async () => {
    const { status, version, rounds, allowedActions } = (await detail()).review.sequences[0];
    return [status, version, rounds.map(round => [round.intervalDays, round.dueDate, round.passBusinessDate]), allowedActions];
  };
  const afterLocked = await projection();
  const changed = await patch({ baseVersion: 1, intervals: [{ round: 2, days: 4 }] });
  const afterChange = await projection();
  seedPasses(db, taskId, sequenceId, dates.slice(1), 2, 6);
  const terminalWrites = [
    await projectError(await post(sequence + '/pause', { baseVersion: 6 })),
    await projectError(await post(sequence + '/resume', { baseVersion: 6 })),
    await projectError(await patch({ baseVersion: 6, intervals: [{ round: 5, days: 31 }] })),
  ];
  expect(JSON.stringify({
    locked: [locked.status(), lockedProblem.code, lockedProblem.lockedFields],
    afterLocked, changed: changed.status(), afterChange, terminalWrites, afterTerminalWrites: await projection(),
  }, null, 2) + '\n').toMatchSnapshot('review-sequence-locked-http.json');

});

test('任务详情显示复习间隔、按轮保留达标，并禁用在途操作', async ({ page, service }, info) => {
  const formal = [];
  const overflows = [];
  const widths = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
  const results: Record<string, unknown> = {};
  const { taskId, sequenceId, detail } = await reviewFixture(page, service, async id => {
    // 旧画板使用升级保留的无归属任务。
    clearLegacyTaskAttribution((await service.readWorkspace()).database.path, id);
    await page.goto(service.url + '/tasks/' + id);
    await page.locator('.task-review-panel > summary').click();
    await page.getByText('复习间隔', { exact: true }).click();
    await page.getByText('之后各轮在上一次复习完成日期后', { exact: false }).waitFor();
    results.explanation = await page.locator('.task-review-explanation').innerText();
    await compareBoard('explanation', 204);
  });
  await service.setClock('2026-11-16T14:00:00Z');
  seedPasses((await service.readWorkspace()).database.path, taskId, sequenceId, ['2026-11-13']);
  await page.goto(service.url + '/tasks/' + taskId);
  await page.locator('.task-review-panel > summary').click();
  await page.getByRole('button', { name: '暂停复习', exact: true }).waitFor();
  await compareBoard('active', 380);
  const review = page.locator('.task-review-sequence');
  results.active = await review.locator('li').allTextContents();

  let releasePause!: () => void;
  let pauseStarted!: () => void;
  const released = new Promise<void>(resolve => { releasePause = resolve; });
  const started = new Promise<void>(resolve => { pauseStarted = resolve; });
  await page.route('**/review-sequences/*/pause', async route => {
    pauseStarted();
    await released;
    await route.continue();
  });
  const pause = review.getByRole('button', { name: '暂停复习', exact: true });
  await pause.click();
  await started;
  results.whileWriting = await review.getByRole('button').evaluateAll(buttons =>
    buttons.map(button => [(button as HTMLButtonElement).disabled, button.textContent?.trim()]));
  releasePause();
  await review.getByRole('button', { name: '恢复复习', exact: true }).waitFor();
  results.paused = await review.getByText(/已暂停$/).innerText();

  await review.getByRole('button', { name: '调整剩余间隔', exact: true }).click();
  const edit = page.getByRole('dialog', { name: '调整剩余复习间隔' });
  results.editable = await edit.getByRole('spinbutton').evaluateAll(fields =>
    fields.map(field => [(field as HTMLInputElement).ariaLabel, (field as HTMLInputElement).value]));
  await edit.getByRole('spinbutton', { name: '第 2 轮（天）' }).fill('4');
  await edit.getByRole('button', { name: '保存间隔' }).click();
  await edit.waitFor({ state: 'hidden' });
  await review.getByText('到期 11月17日 · 间隔 4 天', { exact: true }).waitFor();
  results.adjusted = await review.locator('li').nth(1).innerText();
  await review.getByRole('button', { name: '恢复复习', exact: true }).click();
  await review.getByRole('button', { name: '暂停复习', exact: true }).waitFor();
  const sequence = (await detail()).review.sequences[0];
  results.resumed = [sequence.status, sequence.version, sequence.rounds[0].passBusinessDate, sequence.rounds[1].dueDate];

  expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('review-sequence-browser.json');
  expect(JSON.stringify(overflows, null, 2) + '\n').toMatchSnapshot('review-sequence-overflow.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('review-sequence-formal.json');
  }

  async function compareBoard(state: string, height: number) {
    const reference = await readFile(new URL(`./expected/review-sequence-${state}-board.png`, import.meta.url));
    const card = page.locator('.task-review-panel');
    for (const viewport of widths) {
      await page.setViewportSize(viewport);
      await page.evaluate(async () => { await document.fonts.ready; });
      await card.scrollIntoViewIfNeeded();
      const bounds = await card.boundingBox();
      if (!bounds) throw new Error('复习卡片不可见');
      const left = Math.round(bounds.x);
      const top = Math.round(bounds.y);
      const image = await page.screenshot({ animations: 'disabled' });
      const result = await componentEvidence(info, `review-sequence-${state}-${viewport.width}`, image, reference,
        { top, left, right: left + 440, bottom: top + height }, {});
      formal.push({ state, width: viewport.width, withinTolerance: result.differingPixels <= 7_000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      overflows.push({ state, viewport, overflow });
    }
  }
});
