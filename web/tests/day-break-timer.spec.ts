import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, type BrowserContext, type Request } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

const chimePath = '/api/break-timers/chime';

async function observeChimes(context: BrowserContext) {
  const requests: string[] = [];
  await context.route('**' + chimePath, async route => {
    const request = route.request();
    requests.push(request.method() + (request.headers()['idempotency-key'] ? '（带旧头）' : ''));
    await route.fulfill({ json: { code: 'SUCCESS', message: '成功', data: null } });
  });
  return requests;
}

test('固定十分钟的休息随日期、页面和刷新继续倒数', async ({ page, service }) => {
  const chimes = await observeChimes(page.context());
  const { data } = await goalTestSession(page, service);
  await data('PATCH', '/schedule/settings', { baseVersion: 0, restMinutes: 5 });
  const day = service.url + '/day/2026-11-19';
  const elapsed = (seconds: number) => page.clock.setFixedTime(Date.parse('2026-11-19T04:00:00Z') + seconds * 1000);
  await elapsed(0);
  await page.goto(day);
  const button = page.getByRole('button', { name: /^(休息 10 分钟|剩余 \d\d:\d\d)$/ });
  await button.click();
  await page.getByRole('button', { name: '剩余 10:00' }).waitFor();
  await elapsed(1);
  await page.getByRole('button', { name: '剩余 09:59' }).waitFor();
  const first = await button.innerText();
  await page.getByRole('button', { name: '前一天' }).click();
  await page.waitForURL('**/day/2026-11-18');
  await elapsed(62);
  await page.getByRole('button', { name: '剩余 08:58' }).waitFor();
  const yesterday = await button.innerText();
  await page.getByRole('link', { name: '目标', exact: true }).click();
  await page.waitForURL('**/goals');
  const elsewhere = await button.count();
  await elapsed(242);
  await page.goto(day);
  await page.reload();
  const reloaded = await button.innerText();
  await elapsed(599);
  await page.getByRole('button', { name: '剩余 00:01' }).waitFor();
  const last = await button.innerText();
  await page.getByRole('link', { name: '目标', exact: true }).click();
  await page.waitForURL('**/goals');
  await Promise.all([
    page.waitForRequest(request => request.url().endsWith(chimePath), { timeout: 4000 }),
    elapsed(600),
  ]);
  await page.goto(day);
  await page.getByRole('button', { name: '休息 10 分钟' }).waitFor();
  const ended = await button.innerText();
  expect([first, yesterday, elsewhere, reloaded, last, ended, chimes.join(',')].join(' · ') + '\n').toMatchSnapshot('day-break-countdown.txt');
});

test('任务继续计时直到确认暂停，结束休息后由用户手动继续', async ({ page, service }) => {
  const chimes = await observeChimes(page.context());
  const { data, mcp, createTask } = await goalTestSession(page, service);
  const date = '2026-11-20';
  const day = '/days/' + date;
  const work = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK');
  const activityTagId = work.activityTagId;
  const taskId = await createTask({ name: '核对资料', activityTagId });
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '11:00', endTime: '13:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  });
  await data('PATCH', '/schedule/settings', { baseVersion: 0, focusMinutes: 60 });
  await data('POST', day + '/plan', {
    items: [{ kind: 'TASK', taskId, activityTagId, aiReason: null,
      timeRange: { start: { local: date + 'T12:00' }, end: { local: date + 'T13:00' } } }],
  }, mcp);
  const time = async (minutes: number) => {
    const instant = new Date(Date.parse(date + 'T04:00:00Z') + minutes * 60_000);
    await service.setClock(instant.toISOString());
    await page.clock.setFixedTime(instant);
  };
  const facts = async () => {
    const plan = await data('GET', day);
    const review = await data('GET', day + '/review');
    const execution = plan.items[0].execution;
    return {
      runningTask: plan.runningTimer?.ownerName ?? null, actualSeconds: execution.actualSeconds,
      segments: execution.segments.length, planItems: plan.items.length,
      unplannedActivities: plan.unplannedActivities.length, scheduleActivities: (plan.scheduleActivities ?? []).length,
      reviewItems: review.items.length, reviewActivities: review.unplannedActivities.length,
      reviewActualSeconds: review.summary.plannedActualSeconds,
    };
  };
  await time(0);
  await page.goto(service.url + '/day/' + date);
  const task = page.locator('article[data-kind="TASK"]');
  const control = (name: string) => task.getByRole('button', { name, exact: true });
  const rest = page.getByRole('button', { name: '休息 10 分钟', exact: true });
  const remaining = page.getByRole('button', { name: /^剩余 \d\d:\d\d$/ });
  const dialog = page.getByRole('dialog', { name: '暂停当前任务并开始休息？' });
  await control('开始计时').click();
  await control('暂停计时').waitFor();
  await time(1);
  await rest.click();
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await rest.waitFor();
  const cancelled = await facts();

  await time(2);
  await page.getByRole('button', { name: '前一天' }).click();
  await page.waitForURL('**/day/2026-11-19');
  await rest.click();
  await dialog.getByRole('button', { name: '暂停并开始休息', exact: true }).click();
  await remaining.waitFor();
  await page.getByRole('button', { name: '后一天' }).click();
  await page.waitForURL('**/day/' + date);
  await control('继续计时').waitFor();
  await time(4);
  await remaining.click();
  await rest.waitFor();
  await time(13);
  const early = await facts();

  await rest.click();
  await remaining.waitFor();
  await time(23);
  await rest.waitFor();
  const natural = await facts();
  await control('继续计时').click();
  await control('暂停计时').waitFor();
  await time(26);
  await control('暂停计时').click();
  await control('继续计时').waitFor();
  const resumed = await facts();
  expect(JSON.stringify({ cancelled, early, natural, resumed, chimes }, null, 2) + '\n').toMatchSnapshot('day-break-task.json');
});

test('其他标签页能提前结束同一轮，退出浏览器后到点不补响', async ({ service }) => {
  const profile = await mkdtemp(join(tmpdir(), 'planloom-break-chromium-'));
  const day = service.url + '/day/2026-11-19';
  const previousDay = service.url + '/day/2026-11-18';
  const open = (restore = false) => chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, args: restore ? ['--restore-last-session'] : [],
    ignoreDefaultArgs: ['--disable-restore-session-state'],
  });
  let context = await open();
  try {
    const chimes = await observeChimes(context);
    const first = context.pages()[0];
    const second = await context.newPage();
    await first.clock.install();
    await Promise.all([first.goto(day), second.goto(previousDay)]);
    const rest = { name: '休息 10 分钟', exact: true };
    const remaining = { name: /^剩余 \d\d:\d\d$/ };
    await second.getByRole('button', rest).waitFor();
    await first.getByRole('button', rest).click();
    await second.getByRole('button', remaining).click();
    await first.getByRole('button', rest).waitFor();
    await first.clock.fastForward(601_000);
    const afterEarlyEnd = await first.getByRole('button', rest).innerText();
    await first.clock.setSystemTime(new Date());
    await second.getByRole('button', rest).click();
    await first.getByRole('button', remaining).waitFor();
    await context.close();

    context = await open(true);
    const reopenedChimes = await observeChimes(context);
    const reopened = context.pages().find(page => page.url() === day);
    if (!reopened) throw new Error('Chromium 未恢复上次打开的日计划标签页。');
    const timer = reopened.getByRole('button', { name: /^(休息 10 分钟|剩余 \d\d:\d\d)$/ });
    const afterExit = await timer.innerText();
    // Playwright 的时钟覆盖该 Chromium 上下文里的全部恢复页。
    await context.clock.install();
    await context.clock.fastForward(11 * 60_000);
    expect(JSON.stringify({ afterEarlyEnd, afterExit, chimes, reopenedChimes }, null, 2) + '\n')
      .toMatchSnapshot('day-break-exit.json');
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test('刷新加载期间到点，页面恢复后只提醒一次', async ({ page, service }) => {
  const chimes = await observeChimes(page.context());
  const zero = Date.parse('2026-11-19T04:00:00Z');
  await page.clock.setFixedTime(zero);
  await page.goto(service.url + '/day/2026-11-19');
  const idle = page.getByRole('button', { name: '休息 10 分钟' });
  await idle.click();
  await page.getByRole('button', { name: '剩余 10:00' }).waitFor();
  await page.clock.setFixedTime(zero + 599_000);
  await page.getByRole('button', { name: '剩余 00:01' }).waitFor();
  await page.route('**/assets/*.js', async route => {
    await page.clock.setFixedTime(zero + 602_000);
    await route.continue();
  }, { times: 1 });
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith(chimePath), { timeout: 5000 }),
    page.reload(),
  ]);
  await idle.waitFor();
  await page.reload();
  expect([await idle.innerText(), ...chimes].join(' · ') + '\n').toMatchSnapshot('day-break-reload-due.txt');
});

test('发起页错过开始广播并刷新，其他标签页仍发送一次真实提示音请求', async ({ page, context, service }) => {
  const requests: Request[] = [];
  context.on('request', request => {
    if (request.url().endsWith(chimePath)) requests.push(request);
  });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('missed-break-start')) return;
    const Channel = window.BroadcastChannel;
    window.BroadcastChannel = class extends Channel {
      constructor(name: string) {
        super(name);
        if (name !== 'planloom.break-timer') return;
        this.addEventListener('message', event => {
          if (!event.data.round) return;
          sessionStorage.setItem('missed-break-start', 'yes');
          event.stopImmediatePropagation();
        });
      }
    };
  });
  const zero = Date.parse('2026-11-19T04:00:00Z');
  const day = service.url + '/day/2026-11-19';
  const observer = await context.newPage();
  const idle = { name: '休息 10 分钟', exact: true };
  const active = { name: '剩余 10:00', exact: true };
  await context.clock.setFixedTime(zero);
  await Promise.all([page.goto(day), observer.goto(day)]);
  await observer.getByRole('button', idle).and(observer.locator(':enabled')).waitFor();
  await page.getByRole('button', idle).click();
  await observer.getByRole('button', active).waitFor();
  await page.waitForFunction(() => sessionStorage.getItem('missed-break-start') === 'yes');
  const initiatingTab = await page.getByRole('button', idle).innerText();
  await page.reload();
  const afterReload = await page.getByRole('button', active).innerText();

  const requested = context.waitForEvent('response', {
    predicate: response => response.url().endsWith(chimePath), timeout: 7000,
  }).catch(() => null);
  await context.clock.setFixedTime(zero + 600_000);
  const [response, firstIdle, secondIdle] = await Promise.all([
    requested, page.getByRole('button', idle).innerText(), observer.getByRole('button', idle).innerText(),
  ]);
  const dispatched = await Promise.all(requests.map(async request => {
    const headers = await request.allHeaders();
    return { method: request.method(), site: headers['sec-fetch-site'],
      bearer: !!headers.authorization, oldKey: !!headers['idempotency-key'] };
  }));
  expect(JSON.stringify({
    initiatingTab, afterReload, firstIdle, secondIdle, requests: dispatched,
  }, null, 2) + '\n').toMatchSnapshot('day-break-start-reload.json');
  // 无可用音频输出的宿主会返回明确的播放错误。两种宿主都校验真实业务响应。
  const playbackFailed = response?.status() === 500;
  const result = response && {
    status: response.status(),
    contentType: response.headers()['content-type'].split(';')[0],
    body: await response.json(),
  };
  expect(JSON.stringify(result, null, 2) + '\n')
    .toMatchSnapshot(playbackFailed ? 'day-break-audio-error.json' : 'day-break-audio-success.json');
});

test('提示音响应丢失后重建 Worker，旧标签页不重复播放且下一轮仍提示', async ({ page, context, service }) => {
  const requests: string[] = [];
  await context.route('**' + chimePath, async route => {
    requests.push(route.request().method() + (route.request().headers()['idempotency-key'] ? '（带旧头）' : ''));
    await route.abort('failed');
  });
  const zero = Date.parse('2026-11-19T04:00:00Z');
  const day = service.url + '/day/2026-11-19';
  const idle = { name: '休息 10 分钟', exact: true };
  const active = { name: '剩余 10:00', exact: true };
  const tabs = await context.newPage();
  await context.clock.setFixedTime(zero);
  await Promise.all([page.goto(day), tabs.goto(day)]);
  const cdp = await context.newCDPSession(page);
  const workerTargets = async () => (await cdp.send('Target.getTargets')).targetInfos
    .filter(target => target.type === 'shared_worker' && target.url.startsWith(service.url));
  await page.getByRole('button', idle).click();
  await tabs.getByRole('button', active).waitFor();
  const previous = await tabs.evaluate(() => sessionStorage.getItem('planloom.break-timer'));
  const [original] = await workerTargets();
  await Promise.all([
    context.waitForEvent('requestfailed', request => request.url().endsWith(chimePath)),
    context.clock.setFixedTime(zero + 600_000),
  ]);
  await page.getByRole('button', idle).waitFor();
  await tabs.getByRole('button', idle).waitFor();
  if (!original || !previous) throw new Error('休息轮次或初始 Worker 未就绪');
  await cdp.send('Target.closeTarget', { targetId: original.targetId });
  // 还原未收到广播的标签页在同一轮次留下的会话状态。
  await tabs.evaluate(saved => sessionStorage.setItem('planloom.break-timer', saved), previous);
  await tabs.reload();
  await tabs.getByRole('button', idle).and(tabs.locator(':enabled')).waitFor();
  await page.reload();
  await page.getByRole('button', idle).and(page.locator(':enabled')).waitFor();
  const [replacement] = await workerTargets();
  const afterReload = [...requests];

  await tabs.getByRole('button', idle).click();
  await page.getByRole('button', active).waitFor();
  await Promise.all([
    context.waitForEvent('requestfailed', request => request.url().endsWith(chimePath)),
    context.clock.setFixedTime(zero + 1_200_000),
  ]);
  await tabs.getByRole('button', idle).waitFor();
  expect(JSON.stringify({ rebuilt: !!replacement && original.targetId !== replacement.targetId, afterReload, requests }, null, 2) + '\n')
    .toMatchSnapshot('day-break-worker-rebuild.json');
});

test('计划外活动也须暂停确认，过期确认不会暂停另一条活动', async ({ page, context, service }) => {
  await observeChimes(context);
  const { data } = await goalTestSession(page, service);
  const day = '/days/2026-11-19';
  const tag = (await data('GET', '/activity-tags')).items.find((entry: { builtinCode: string }) => entry.builtinCode === 'WORK');
  for (const name of ['阅读', '整理']) {
    await data('POST', day + '/unplanned-activities', { name, activityTagId: tag.activityTagId });
  }
  const other = await context.newPage();
  const url = service.url + '/day/2026-11-19';
  await Promise.all([page.goto(url), other.goto(url)]);
  const activity = (name: string) => other.locator('article').filter({ has: other.getByRole('button', { name, exact: true }) });
  const read = activity('阅读');
  const sort = activity('整理');
  await read.getByRole('button', { name: '开始计时' }).click();
  await read.getByRole('button', { name: '暂停计时' }).waitFor();

  const rest = page.getByRole('button', { name: '休息 10 分钟' });
  const dialog = page.getByRole('dialog', { name: '暂停当前任务并开始休息？' });
  const confirm = dialog.getByRole('button', { name: '暂停并开始休息' });
  await rest.click();
  await dialog.getByText('阅读', { exact: true }).waitFor();
  await service.setClock('2026-11-19T04:01:00Z');
  await sort.getByRole('button', { name: '开始计时' }).click();
  await other.getByRole('dialog', { name: '暂停并开始' }).getByRole('button', { name: '暂停并开始' }).click();
  await sort.getByRole('button', { name: '暂停计时' }).waitFor();
  const [rejected] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/stop') && response.request().method() === 'POST'),
    confirm.click(),
  ]);
  await dialog.getByRole('button', { name: '取消' }).click();
  const before = await data('GET', day);
  await service.setClock('2026-11-19T04:02:00Z');
  await rest.click();
  await dialog.getByText('整理', { exact: true }).waitFor();
  await confirm.click();
  await page.getByRole('button', { name: /^剩余 \d\d:\d\d$/ }).waitFor();
  const after = await data('GET', day);
  expect(JSON.stringify({
    rejected: (await rejected.json()).code, stillRunning: before.runningTimer.ownerName,
    afterConfirmation: after.runningTimer?.ownerName ?? null,
    pausedMinutes: after.unplannedActivities.map((entry: { actualSeconds: number }) => entry.actualSeconds / 60),
  }, null, 2) + '\n').toMatchSnapshot('day-break-stale-confirmation.json');
});
