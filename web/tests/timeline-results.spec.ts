import { expect } from '@playwright/test';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDayExecution } from './day-plan-interactions';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test.use({ initialClock: '2026-11-18T04:00:00Z' });

test('六题任务的当天结果独立保存，取消时保留计时', async ({ page, service }) => {
  const { data, mcp, createTask } = await goalTestSession(page, service);
  const study = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY');
  const date = '2026-11-19';
  const day = '/days/' + date;
  const setTime = (time: string) => service.setClock(date + 'T' + time + ':00Z');
  const names = ['六道题，今天做完前三道', '六道题，今天只做了两道', '六道题，今天忘记计时'];
  const taskIds = await Promise.all(names.map(name => createTask({
    name, activityTagId: study.activityTagId, completionCriteria: '做完全部六道题',
  })));
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '06:00', endTime: '10:00', activityTagId: study.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  });
  await data('POST', day + '/plan', {
    items: taskIds.map((taskId, index) => ({
      kind: 'TASK', taskId, activityTagId: study.activityTagId, aiReason: '今天安排前三道',
      timeRange: { start: { local: date + 'T0' + (index + 6) + ':00' }, end: { local: date + 'T0' + (index + 6) + ':15' } },
    })),
  }, mcp);
  await setTime('04:00');
  await page.goto(service.url + '/day/' + date);
  const button = (index: number, name: string) => page.getByRole('button', { name: names[index], exact: true })
    .locator('xpath=ancestor::article[1]').getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog', { name: '记录本次结果' });
  const submit = async () => {
    await dialog.getByRole('button', { name: '确认', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
  };
  const outcomes = () => data('GET', day).then(plan => plan.items.map((entry: { execution: {
    status: string; actualSeconds: number | null; timerPaused?: boolean;
  } }) => [entry.execution.status, entry.execution.actualSeconds, entry.execution.timerPaused ?? false]));
  await button(0, '开始计时').click();
  await button(0, '结束本次').click();
  await dialog.getByRole('radio', { name: '本次未完成' }).check();
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await button(0, '暂停计时').waitFor();
  const focusAfterCancel = await button(0, '结束本次').evaluate(node => node === document.activeElement);
  const runningAfterCancel = (await data('GET', day)).runningTimer?.ownerName;
  await setTime('04:15');
  await button(0, '结束本次').click();
  await dialog.getByRole('radio', { name: '本次已完成' }).check();
  const wholeTaskDefault = await dialog.getByRole('checkbox', { name: '同时完成整个任务' }).isChecked();
  await submit();
  await button(0, '结束本次').waitFor({ state: 'hidden' });
  await button(1, '开始计时').click();
  await button(1, '暂停计时').waitFor();
  await setTime('04:30');
  await button(1, '暂停计时').click();
  await button(1, '结束本次').click();
  await dialog.getByRole('radio', { name: '本次未完成' }).check();
  await submit();
  await button(1, '结束本次').waitFor({ state: 'hidden' });
  await button(2, '记录本次结果').click();
  const manualDefault = await dialog.getByRole('radio', { name: '本次已完成' }).isChecked();
  await dialog.getByText('任务完成标准 · 做完全部六道题', { exact: true }).waitFor();
  await dialog.getByRole('checkbox', { name: '同时完成整个任务' }).check();
  await submit();
  await button(2, '记录本次结果').waitFor({ state: 'hidden' });
  await page.reload();
  const final = await outcomes();
  await page.getByText('本次未完成', { exact: true }).waitFor();
  const incomplete = await page.getByText('本次未完成', { exact: true }).count();
  const completionMarks = await page.getByRole('img', { name: '本次已完成', exact: true }).count();
  await page.goto(service.url + '/tasks');
  const taskStatus = async (name: string) => {
    const taskRow = page.getByRole('link', { name, exact: true }).locator('xpath=ancestor::tr[1]');
    await taskRow.waitFor();
    return (await taskRow.getByRole('button', { name: `确认完成「${name}」`, exact: true }).count()) ? '待办' : '已完成';
  };
  const taskStatuses = await Promise.all(names.map(taskStatus));
  expect(JSON.stringify({ runningAfterCancel, focusAfterCancel, wholeTaskDefault, manualDefault, final, taskStatuses, incomplete, completionMarks }, null, 2) + '\n').toMatchSnapshot('timeline-results.json');
});

test('复习、生活计划、作息和计划外活动按各自条件记录本次结果', async ({ page, service }, info) => {
  const { data, mcp, createTask, preview } = await goalTestSession(page, service);
  const date = '2026-11-19';
  const day = '/days/' + date;
  const setTime = (time: string) => service.setClock(date + 'T' + time + ':00Z');
  const tags = (await data('GET', '/activity-tags')).items as { builtinCode: string; activityTagId: string; version: number }[];
  const study = tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId;
  const mealTag = tags.find(tag => tag.builtinCode === 'MEAL')!;
  const meal = mealTag.activityTagId;
  await data('PATCH', '/activity-tags/' + meal, { baseVersion: mealTag.version, includeInPlan: true });
  const reviewTaskId = await createTask({
    name: '巩固集合运算', activityTagId: study, needsReview: true, completionCriteria: '正确写出交集',
  });
  const reviewTask = '/tasks/' + reviewTaskId;
  const { previewBasis } = await preview(reviewTask, 0);
  const { reviewSequenceId } = await data('POST', reviewTask + '/complete', { baseVersion: 0, previewBasis });
  const linkedTaskId = await createTask({ name: '清点器材', activityTagId: study, completionCriteria: '盘点所有器材' });
  await data('PUT', '/schedule/template', {
    baseSlots: [
      { startTime: '09:00', endTime: '11:00', activityTagId: study, fixedOccupied: false },
      { startTime: '11:00', endTime: '11:30', activityTagId: meal, fixedOccupied: false },
      { startTime: '12:00', endTime: '12:30', activityTagId: meal, fixedOccupied: true },
    ],
    weekdayOverrides: [],
  });
  const range = (start: string, end: string) => ({ start: { local: date + 'T' + start }, end: { local: date + 'T' + end } });
  await data('POST', day + '/plan', {
    items: [
      { kind: 'REVIEW', taskId: reviewTaskId, review: { reviewSequenceId, round: 1 }, activityTagId: study, aiReason: null, timeRange: range('10:00', '10:30') },
      { kind: 'LIFE', activityTagId: meal, aiReason: null, timeRange: range('11:00', '11:30') },
    ],
  }, mcp);
  await setTime('04:00');
  for (const [name, taskId] of [['整理资料', undefined], ['擦拭桌面', undefined], ['盘点器材', linkedTaskId]]) {
    await data('POST', day + '/unplanned-activities', { name, activityTagId: study, taskId });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + '/day/' + date);
  const review = page.locator('article[data-kind="REVIEW"]');
  const life = page.locator('article[data-kind="LIFE"]');
  const schedule = page.locator('article.day-schedule-card').filter({ hasText: '12:00–12:30' });
  const activity = (name: string) => page.getByRole('button', { name, exact: true }).locator('xpath=ancestor::article[1]');
  const dialog = page.getByRole('dialog', { name: '记录本次结果' });
  const finish = dialog.getByRole('button', { name: '确认', exact: true });
  const selectComplete = () => dialog.getByRole('radio', { name: '本次已完成' }).check();
  const dismiss = async () => {
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
  };
  const confirm = async () => {
    await finish.click();
    await dialog.waitFor({ state: 'hidden' });
  };
  const toggle = dialog.getByRole('checkbox', { name: '同时完成整个任务' });

  const passPath = '/review-sequences/' + reviewSequenceId + '/rounds/1/pass';
  const passResponse = () => page.waitForResponse(
    response => response.url() === service.url + '/api' + passPath && response.request().method() === 'POST');
  const undoPass = async () => data('POST', passPath + '/undo', {
    baseVersion: (await data('GET', reviewTask)).review.sequences[0].version,
  });
  const readReview = async () => (await data('GET', day)).items.find((item: { kind: string }) => item.kind === 'REVIEW');
  const reviewMarker = review.getByRole('button', { name: '记录本次结果', exact: true });
  const reviewStart = review.getByRole('button', { name: '开始计时', exact: true });

  await reviewMarker.click();
  await confirm();
  await review.getByRole('button', { name: '巩固集合运算', exact: true }).click();
  await openDayExecution(page);
  await page.getByRole('button', { name: '补录时段', exact: true }).click();
  const backfill = page.getByRole('dialog', { name: '补录时段', exact: true });
  await backfill.getByLabel('开始时刻').fill(date + 'T10:00');
  await backfill.getByLabel('结束时刻').fill(date + 'T10:02');
  await backfill.getByRole('button', { name: '保存', exact: true }).click();
  await backfill.waitFor({ state: 'hidden' });
  const beforeUndo = await readReview();
  await undoPass();
  await page.reload();
  await reviewMarker.waitFor();
  const afterBackfillUndo = await readReview();
  const backfilledPass = {
    afterBackfill: beforeUndo.execution.status,
    afterUndo: afterBackfillUndo.execution.status,
    seconds: afterBackfillUndo.execution.actualSeconds,
    passed: !!afterBackfillUndo.review.passedAt,
    canStartFromTimeline: await reviewStart.isVisible(),
  };

  await reviewStart.click();
  await review.getByRole('button', { name: '结束本次', exact: true }).waitFor();
  await setTime('04:05');
  const reviewTimerId = (await data('GET', day)).runningTimer.segmentId;
  await reviewMarker.click();
  const db = new DatabaseSync(join(service.workspace, 'planloom.db'));
  let failedPass;
  try {
    // 达标、执行结果和停表先写入，再中断同一事务。
    db.exec(`
      CREATE TRIGGER reject_review_pass AFTER INSERT ON review_pass
      WHEN EXISTS (
        SELECT 1 FROM plan_item_execution execution
        JOIN execution_segment segment ON segment.plan_item_id = execution.plan_item_id
        WHERE execution.plan_item_id = NEW.plan_item_id AND execution.status = 'COMPLETED'
          AND segment.id = ${BigInt(reviewTimerId)} AND segment.ended_at IS NOT NULL
      )
      BEGIN SELECT RAISE(ABORT, '隔离测试中断复习达标'); END;
    `);
    const rejectedPass = passResponse();
    await finish.click();
    const rejected = await rejectedPass;
    const problem = await rejected.json();
    await dialog.getByRole('alert').waitFor();
    const dayAfterFailure = await data('GET', day);
    const reviewAfterFailure = await readReview();
    failedPass = {
      status: rejected.status(),
      code: problem.code,
      sameTimer: dayAfterFailure.runningTimer?.segmentId === reviewTimerId,
      execution: reviewAfterFailure.execution.status,
      seconds: reviewAfterFailure.execution.actualSeconds,
      passed: !!reviewAfterFailure.review.passedAt,
      legacyHeader: !!(await rejected.request().allHeaders())['idempotency-key'],
    };
  } finally {
    db.exec('DROP TRIGGER IF EXISTS reject_review_pass');
    db.close();
  }
  await dialog.getByRole('button', { name: '保留输入，继续编辑', exact: true }).click();
  const retriedPass = passResponse();
  await finish.click();
  await dialog.waitFor({ state: 'hidden' });
  const retried = await retriedPass;
  const reviewAfterRetry = await readReview();
  const retriedPassResult = {
    status: retried.status(),
    legacyHeader: !!(await retried.request().allHeaders())['idempotency-key'],
    execution: reviewAfterRetry.execution.status,
    passed: !!reviewAfterRetry.review.passedAt,
    running: (await data('GET', day)).runningTimer ?? null,
    seconds: reviewAfterRetry.execution.actualSeconds,
  };
  await undoPass();
  await page.reload();
  await reviewMarker.click();
  await dialog.getByRole('radio', { name: '本次未完成' }).check();
  await confirm();
  await review.getByText('本次未完成', { exact: true }).waitFor();
  const reviewUnfinished = (await data('GET', day)).items.find((item: { kind: string }) => item.kind === 'REVIEW');
  await review.getByRole('button', { name: '记录本次结果', exact: true }).click();
  const reviewStandard = await dialog.getByRole('region', { name: '确认复习达标', exact: true }).innerText();
  const reviewWholeTask = await toggle.count();
  await confirm();
  await undoPass();
  await page.reload();
  await review.getByRole('button', { name: '记录本次结果', exact: true }).waitFor();
  const afterUndo = await data('GET', day);
  const reopenedReview = afterUndo.items.find((item: { kind: string }) => item.kind === 'REVIEW');
  const resumeReview = review.getByRole('button', { name: '恢复执行', exact: true });
  const undonePass = {
    canResumeFromTimeline: await resumeReview.isVisible(),
    execution: reopenedReview.execution.status,
    running: afterUndo.runningTimer ?? null,
    seconds: reopenedReview.execution.actualSeconds,
    passed: !!reopenedReview.review.passedAt,
  };
  await resumeReview.click();
  await page.getByRole('dialog', { name: '恢复执行并开始计时' })
    .getByRole('button', { name: '恢复执行', exact: true }).click();
  await review.getByRole('button', { name: '暂停计时', exact: true }).waitFor();
  const resumedTimer = (await data('GET', day)).runningTimer;
  const resumedPass = { newSegment: resumedTimer.segmentId !== reviewTimerId, state: resumedTimer.state };
  await setTime('04:06');
  await review.getByRole('button', { name: '结束本次', exact: true }).click();
  await confirm();

  const extraReviewName = '补做集合复习';
  const extraReview = activity(extraReviewName);
  await data('POST', day + '/unplanned-activities', {
    name: extraReviewName, activityTagId: study, taskId: reviewTaskId, review: { reviewSequenceId, round: 1 },
  });
  await page.reload();
  await extraReview.getByRole('button', { name: '开始计时', exact: true }).click();
  await extraReview.getByRole('button', { name: '结束本次', exact: true }).waitFor();
  await setTime('04:07');
  await extraReview.getByRole('button', { name: '记录本次结果', exact: true }).click();
  await confirm();
  await extraReview.getByRole('img', { name: '本次已完成', exact: true }).waitFor();
  await undoPass();
  await page.reload();
  await extraReview.getByRole('button', { name: '记录本次结果', exact: true }).waitFor();
  const afterActivityUndo = await data('GET', day);
  const reopenedActivity = afterActivityUndo.unplannedActivities.find((entry: { name: string }) => entry.name === extraReviewName);
  const undoneActivityPass = {
    canStartFromTimeline: await extraReview.getByRole('button', { name: '开始计时', exact: true }).isVisible(),
    result: reopenedActivity.executionResult ?? null,
    running: afterActivityUndo.runningTimer ?? null,
    seconds: reopenedActivity.actualSeconds,
    passed: !!reopenedActivity.review.passedAt,
    taskStatus: (await data('GET', reviewTask)).task.status,
  };

  const extraReviewMarker = extraReview.getByRole('button', { name: '记录本次结果', exact: true });
  await extraReviewMarker.click();
  await dialog.getByRole('radio', { name: '本次未完成' }).check();
  await confirm();
  await extraReview.getByText('本次未完成', { exact: true }).waitFor();
  await extraReviewMarker.click();
  await confirm();
  await undoPass();
  await page.reload();
  await extraReviewMarker.waitFor();
  const previousActivityResult = (await data('GET', day)).unplannedActivities
    .find((entry: { name: string }) => entry.name === extraReviewName).executionResult ?? null;

  await review.getByRole('button', { name: '记录本次结果', exact: true }).click();
  await confirm();

  await life.getByRole('button', { name: '记录本次结果', exact: true }).click();
  const lifeWholeTask = await toggle.count();
  await confirm();

  const scheduleNotStarted = await schedule.getByText('未开始', { exact: true }).isVisible();
  const secondWindow = await page.context().newPage();
  await secondWindow.goto(service.url + '/day/' + date);
  await schedule.getByRole('button', { name: /^记录本次结果/ }).click();
  const scheduleWholeTask = await toggle.count();
  await dialog.getByRole('radio', { name: '本次未完成' }).check();
  const otherSchedule = secondWindow.locator('article.day-schedule-card').filter({ hasText: '12:00–12:30' });
  await otherSchedule.getByRole('button', { name: /^记录本次结果/ }).click();
  await secondWindow.getByRole('dialog', { name: '记录本次结果' }).getByRole('button', { name: '确认', exact: true }).click();
  await otherSchedule.getByRole('img', { name: '本次已完成', exact: true }).waitFor();
  const staleResult = page.waitForResponse(response => response.url().endsWith('/execution-result') && response.request().method() === 'POST');
  await finish.click();
  const staleResponse = await staleResult;
  const staleStatus = staleResponse.status();
  const staleCode = (await staleResponse.json()).code;
  const scheduleAfterStale = (await data('GET', day)).scheduleActivities[0].executionResult;
  await secondWindow.close();
  await dialog.getByRole('button', { name: '读取最新反馈', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await schedule.getByRole('img', { name: '本次已完成', exact: true }).waitFor();

  const untimed = activity('擦拭桌面');
  await untimed.getByRole('button', { name: '记录本次结果', exact: true }).click();
  const untimedWholeTask = await toggle.count();
  await confirm();
  await untimed.getByRole('img', { name: '本次已完成', exact: true }).waitFor();

  const paused = activity('整理资料');
  await paused.getByRole('button', { name: '开始计时', exact: true }).click();
  const pauseButton = paused.getByRole('button', { name: '暂停计时', exact: true });
  await pauseButton.waitFor();
  await setTime('04:11');
  await pauseButton.click();
  const continueButton = paused.getByRole('button', { name: '继续计时', exact: true });
  await continueButton.waitFor();
  const endButton = paused.getByRole('button', { name: '结束本次', exact: true });
  await endButton.click();
  await selectComplete();
  await dismiss();
  const pausedAfterCancel = await continueButton.isVisible();
  await setTime('04:12');
  await endButton.click();
  await dialog.getByRole('radio', { name: '本次未完成' }).check();
  await confirm();
  await paused.getByText('本次未完成', { exact: true }).waitFor();

  const linked = activity('盘点器材');
  const linkedRecord = (await data('GET', day)).unplannedActivities.find((entry: { name: string }) => entry.name === '盘点器材');
  const linkedPath = service.url + '/api/unplanned-activities/' + linkedRecord.unplannedActivityId + '/execution-result';
  await linked.getByRole('button', { name: '开始计时', exact: true }).click();
  await linked.getByRole('button', { name: '结束本次', exact: true }).waitFor();
  await setTime('04:20');
  await linked.getByRole('button', { name: '记录本次结果', exact: true }).click();
  await dialog.getByText('任务完成标准 · 盘点所有器材', { exact: true }).waitFor();
  const linkedWholeTaskDefault = await toggle.isChecked();
  await toggle.check();
  await page.mouse.move(0, 0);
  await expect(dialog).toHaveScreenshot('timeline-results-dialog-390.png', { animations: 'disabled' });
  await dialog.screenshot({ path: info.outputPath('timeline-results-dialog-390.png'), animations: 'disabled' });
  await page.route(linkedPath, route => {
    const payload = route.request().postDataJSON();
    payload.taskCompletion.previewBasis = 'pv1:' + '0'.repeat(64);
    return route.continue({ postData: JSON.stringify(payload) });
  }, { times: 1 });
  await finish.click();
  await dialog.getByRole('alert').getByText('预览已过期，请重新预览', { exact: true }).waitFor();
  const afterRejection = await data('GET', day);
  const rejectedActivity = afterRejection.unplannedActivities.find((entry: { name: string }) => entry.name === '盘点器材');
  const rollback = {
    running: afterRejection.runningTimer?.ownerName,
    result: rejectedActivity.executionResult ?? null,
    actualSeconds: rejectedActivity.actualSeconds,
    taskStatus: (await data('GET', '/tasks/' + linkedTaskId)).task.status,
  };
  await dismiss();

  await linked.getByRole('button', { name: '记录本次结果', exact: true }).click();
  await toggle.check();
  await page.route(linkedPath, async route => {
    await route.fetch();
    await route.abort('failed');
  }, { times: 1 });
  await finish.click();
  const completionObservation = await dialog.getByText(/当前业务状态已达到本次操作的目的/).textContent();
  await dialog.getByRole('button', { name: '完成核实' }).click();
  await dialog.waitFor({ state: 'hidden' });

  await page.reload();
  await linked.getByRole('img', { name: '本次已完成', exact: true }).waitFor();
  const end = await data('GET', day);
  const summarize = (entry: { executionResult?: string; actualSeconds: number | null; timerPaused?: boolean }) =>
    [entry.executionResult ?? null, entry.actualSeconds, entry.timerPaused ?? false];
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const taskStatus = (await data('GET', '/tasks/' + linkedTaskId)).task.status;
  expect(JSON.stringify({
    reviewUnfinished: [reviewUnfinished.execution.status, reviewUnfinished.execution.actualSeconds, !!reviewUnfinished.review.passedAt],
    reviewStandard, reviewWholeTask, backfilledPass, failedPass, retriedPassResult, undonePass, resumedPass, undoneActivityPass, previousActivityResult, lifeWholeTask, scheduleWholeTask, scheduleNotStarted,
    staleStatus, staleCode, scheduleAfterStale, untimedWholeTask, pausedAfterCancel,
    linkedWholeTaskDefault, rollback, completionObservation, taskStatus, overflow,
    plan: end.items.map((item: { kind: string; execution: { status: string; actualSeconds: number | null }; review?: { passedAt?: string } }) =>
      [item.kind, item.execution.status, item.execution.actualSeconds, !!item.review?.passedAt]),
    schedule: end.scheduleActivities.map(summarize),
    activities: end.unplannedActivities.map((entry: Parameters<typeof summarize>[0] & { name: string }) =>
      [entry.name, ...summarize(entry)]).sort((a: [string], b: [string]) => a[0].localeCompare(b[0], 'zh')),
  }, null, 2) + '\n').toMatchSnapshot('timeline-results-owner-kinds.json');
});

test('联合完成核对同一次计划执行、停止时段、任务及复习序列', async ({ page, service }) => {
  const { data, mcp, createTask } = await goalTestSession(page, service);
  const activityTagId = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  const date = '2026-11-19';
  const day = '/days/' + date;
  const names = ['分开保存的任务', '联合保存的任务', '未触及的任务'];
  const taskIds = [];
  for (const name of names) taskIds.push(await createTask({ name, activityTagId, needsReview: true }));
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '08:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  });
  await data('POST', day + '/plan', {
    items: taskIds.map((taskId, index) => ({
      kind: 'TASK', taskId, activityTagId, aiReason: null,
      timeRange: {
        start: { local: date + 'T' + String(index + 8).padStart(2, '0') + ':00' },
        end: { local: date + 'T' + String(index + 8).padStart(2, '0') + ':15' },
      },
    })),
  }, mcp);
  const setTime = (time: string) => service.setClock(date + 'T' + time + ':00Z');
  await setTime('04:00');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + '/day/' + date);
  const plan = (await data('GET', day)).items as { planItemId: string }[];
  const writes: [number | null, boolean][] = [];
  const observations = [];
  const dialog = page.getByRole('dialog', { name: '记录本次结果' });
  for (const [index, name] of names.slice(0, 2).entries()) {
    const tile = page.getByRole('button', { name, exact: true }).locator('xpath=ancestor::article[1]');
    await tile.getByRole('button', { name: '开始计时', exact: true }).click();
    await tile.getByRole('button', { name: '结束本次', exact: true }).waitFor();
    await setTime(index === 0 ? '04:10' : '04:20');
    const itemPath = '/plan-items/' + plan[index].planItemId + '/execution';
    await page.route('**/api' + itemPath + '/complete-with-task', async route => {
      const body = route.request().postDataJSON();
      const legacy = 'idempotency-key' in route.request().headers();
      if (index === 0) {
        await data('POST', itemPath + '/status', {
          baseVersion: body.baseVersion, stopRunningSegmentId: body.stopRunningSegmentId, status: 'COMPLETED',
        });
        await data('POST', '/tasks/' + taskIds[index] + '/complete', {
          baseVersion: body.taskBaseVersion, previewBasis: body.taskPreviewBasis,
        });
        writes.push([null, legacy]);
      } else {
        writes.push([(await route.fetch()).status(), legacy]);
      }
      await route.abort('connectionreset');
    }, { times: 1 });
    await tile.getByRole('button', { name: '结束本次', exact: true }).click();
    await dialog.getByRole('radio', { name: '本次已完成' }).check();
    await dialog.getByRole('checkbox', { name: '同时完成整个任务' }).check();
    await dialog.getByRole('button', { name: '确认', exact: true }).click();
    const result = await dialog.getByText(/当前业务状态已达到|当前计划项已完成|当前计划项状态为/).textContent();
    observations.push(result);
    const keep = dialog.getByRole('button', { name: '保留输入，继续编辑' });
    if (await keep.isVisible()) {
      await keep.click();
      await dialog.getByRole('button', { name: '取消', exact: true }).click();
    } else {
      await dialog.getByRole('button', { name: '完成核实', exact: true }).click();
    }
    await dialog.waitFor({ state: 'hidden' });
  }
  const latest = await data('GET', day);
  const facts = await Promise.all(taskIds.map(async (id, index) => {
    const { task, review } = await data('GET', '/tasks/' + id);
    const history = (await data('GET', '/history/TASK/' + id)).items[0];
    const execution = latest.items[index].execution;
    return [execution.status, execution.segments.map((row: { state: string }) => row.state),
      task.status, review.sequences.length, history.operationType,
      history.planItemCompletion?.planItemId === latest.items[index].planItemId,
      history.planItemCompletion?.stoppedSegmentId === execution.segments[0]?.segmentId && Boolean(execution.segments[0]),
      history.planItemCompletion?.reviewSequenceId === review.sequences[0]?.reviewSequenceId && Boolean(review.sequences[0])];
  }));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(JSON.stringify({ observations, writes, facts, overflow }, null, 2) + '\n').toMatchSnapshot('timeline-completion-readback.json');
});
