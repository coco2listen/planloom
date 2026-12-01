import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { prepareWorkspace, test } from './isolated-server';

test('作息首次读取失败显示重试，放弃未保存草稿前确认', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.route(service.url + '/api/schedule', route => route.fulfill({
    status: 503,
    contentType: 'application/problem+json',
    json: { type: 'urn:planloom:problem:internal-error', code: 'INTERNAL_ERROR', status: 503, title: '作息读取失败' },
  }), { times: 1 });
  await page.goto(service.url + '/schedule');
  const readError = page.getByRole('alertdialog', { name: '读取失败' });
  await readError.waitFor();
  const initial = {
    content: await readError.ariaSnapshot(),
    focused: await page.evaluate(() => document.activeElement?.textContent),
  };
  await readError.getByRole('button', { name: '重试' }).click();
  await readError.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '采用建议' }).click();
  await page.route(service.url + '/api/schedule/template', route => route.fulfill({
    status: 503,
    contentType: 'application/problem+json',
    json: { type: 'urn:planloom:problem:internal-error', code: 'INTERNAL_ERROR', status: 503, title: '作息暂未保存。' },
  }), { times: 1 });
  await page.clock.install();
  await page.getByRole('button', { name: '保存作息' }).click();
  const saveError = page.getByRole('alert').filter({ hasText: '作息暂未保存。' });
  await saveError.waitFor();
  await page.clock.fastForward(4001);
  const visibleAfterTimeout = await saveError.isVisible();
  await saveError.getByRole('button', { name: '关闭提示' }).click();
  const failureToast = { afterTimeout: visibleAfterTimeout, afterDismiss: await saveError.isVisible() };
  const rules = page.getByRole('link', { name: '规则与决策' });
  await rules.click();
  const leave = page.getByRole('alertdialog', { name: '有未保存的改动' });
  await leave.waitFor();
  const confirmation = await leave.ariaSnapshot();
  await leave.getByRole('button', { name: '留下' }).click();
  await leave.waitFor({ state: 'hidden' });
  const draftPreserved = {
    path: new URL(page.url()).pathname,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    navBackground: await page.locator('.topbar').evaluate(element => {
      for (let layer: Element | null = element; layer; layer = layer.parentElement) {
        const color = getComputedStyle(layer).backgroundColor;
        if (color !== 'rgba(0, 0, 0, 0)') return color;
      }
      return 'transparent';
    }),
    canSave: await page.getByRole('button', { name: '保存作息' }).isEnabled(),
  };
  await rules.click();
  await leave.getByRole('button', { name: '放弃并离开' }).click();
  await page.waitForURL('**/rules');
  const left = new URL(page.url()).pathname;
  expect(JSON.stringify({ initial, failureToast, confirmation, draftPreserved, left }, null, 2) + '\n')
    .toMatchSnapshot('schedule-read-error-and-leave.json');
});

test('作息保存响应丢失后读回并按原幂等键重试', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  await page.getByRole('link', { name: '前往作息配置', exact: true }).click();
  const saveBar = page.getByRole('region', { name: '保存作息' });
  await saveBar.waitFor();
  const unconfigured = {
    path: new URL(page.url()).pathname,
    guideControls: await page.getByText(/首次引导|返回引导/).count(),
    saveBar: await saveBar.ariaSnapshot(),
  };
  await page.getByRole('button', { name: /基础模板 16:00 – 17:00/ }).click();
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  await editor.getByRole('button', { name: '工作', exact: true }).click();
  await editor.getByRole('button', { name: '应用到草稿' }).click();
  const draft = await saveBar.ariaSnapshot();
  const writeGate = Promise.withResolvers<void>();
  const keys: string[] = [];
  const bodies: string[] = [];
  let firstSave: number | undefined;
  let secondSave: number | undefined;
  await page.route('**/api/schedule/template', async route => {
    keys.push((await route.request().allHeaders())['idempotency-key']);
    bodies.push(route.request().postData() ?? '');
    if (keys.length === 1) await writeGate.promise;
    const upstream = await route.fetch();
    if (keys.length > 1) {
      secondSave = upstream.status();
      await route.fulfill({ response: upstream });
      return;
    }
    firstSave = upstream.status();
    await route.abort('failed');
  });
  await saveBar.getByRole('button', { name: '保存作息' }).click();
  await saveBar.getByText('正在保存', { exact: true }).waitFor();
  const saving = await saveBar.ariaSnapshot();
  writeGate.resolve();
  const readBack = page.getByRole('button', { name: '读回作息', exact: true });
  await readBack.waitFor();
  const retry = page.getByRole('button', { name: '按原请求重试' });
  const uncertain = await saveBar.ariaSnapshot();
  const beforeRetry = await data('GET', '/schedule');
  await readBack.click();
  await saveBar.getByText('已读回当前数据', { exact: true }).waitFor();
  const retryReady = await saveBar.ariaSnapshot();
  await retry.click();
  const saved = page.locator('main > header').getByText('已保存', { exact: true });
  await saved.waitFor();
  const feedback = {
    status: await saved.textContent(),
    saveBarVisible: await saveBar.isVisible(),
    announcements: await page.getByRole('status').allTextContents(),
  };
  const afterRetry = await data('GET', '/schedule');
  expect(JSON.stringify({ unconfigured, draft, saving, uncertain, retryReady, feedback,
    firstSave, secondSave, attempts: keys.length, sameKey: keys[0] === keys[1],
    samePayload: bodies[0] === bodies[1], sameVersion: beforeRetry.template.version.versionId === afterRetry.template.version.versionId,
    savedSlots: afterRetry.template.baseSlots.map(({ startTime, endTime }: { startTime: string; endTime: string }) => [startTime, endTime]),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-uncertain-save-trim.json');
});

const workspaceLaunches = [
  { title: '首次健康检查失败后，作息读回等待当前进程的规划空间', failedHealthChecks: 1 },
  { title: '首次健康检查成功时，作息仍等待工作区核实完成', failedHealthChecks: 0 },
  { title: '连续两次健康检查失败后，作息仍等待工作区核实完成', failedHealthChecks: 2 },
] as const;
for (const { title, failedHealthChecks } of workspaceLaunches) {
  test(title, async ({ page, service }) => {
    const workspaceRequested = Promise.withResolvers<void>();
    const confirmWorkspace = Promise.withResolvers<void>();
    const reads: string[] = [];
    let healthy = failedHealthChecks === 0;
    await page.route('**/api/health', route => healthy ? route.continue() : route.abort());
    await page.route('**/api/settings/planning-space', async route => {
      workspaceRequested.resolve();
      await confirmWorkspace.promise;
      await route.continue();
    });
    await page.route('**/api/schedule', async route => {
      reads.push(route.request().headers()['x-planloom-service-pid'] === String(service.pid) ? '已绑定进程' : '缺少当前进程');
      await route.continue();
    });

    await page.goto(service.url + '/schedule');
    const retry = page.getByRole('button', { name: '立即重试', exact: true });
    const checks: string[][] = [];
    for (let failed = 0; failed < failedHealthChecks; failed++) {
      await retry.waitFor();
      checks.push([...reads]);
      healthy = failed + 1 === failedHealthChecks;
      const suffix = '/api/health';
      const settled = healthy ? page.waitForResponse(response => response.url().endsWith(suffix))
        : page.waitForEvent('requestfailed', request => request.url().endsWith(suffix));
      await retry.click();
      await settled;
    }
    const afterFailure = checks.flat();
    await workspaceRequested.promise;
    await page.evaluate(() => new Promise<void>(done =>
      requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const whileVerifying = [...reads];
    confirmWorkspace.resolve();
    await page.getByRole('button', { name: '时长与偏好', exact: true }).waitFor();
    const counterexamples = [];
    for (const [stage, observed] of [
      ...checks.map((observed, index) => ['健康失败 ' + (index + 1), observed] as const),
      ['工作区待核实', whileVerifying],
      ['工作区已核实', reads],
    ] as const) {
      const expected = stage === '工作区已核实' ? ['已绑定进程'] : [];
      if (JSON.stringify(observed) !== JSON.stringify(expected)) {
        counterexamples.push({ failedHealthChecks, stage, observed, expected });
      }
    }
    expect(JSON.stringify(counterexamples, null, 2) + '\n').toMatchSnapshot('schedule-workspace-counterexamples.json');
    if (failedHealthChecks === 1) {
      expect(JSON.stringify({ afterFailure, whileVerifying, afterVerified: reads }, null, 2) + '\n')
        .toMatchSnapshot('schedule-initial-workspace-admission.json');
    }
  });
}
