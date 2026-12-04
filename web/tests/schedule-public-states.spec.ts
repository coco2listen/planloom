import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { prepareWorkspace, test } from './isolated-server';

test('作息首次读取失败显示重试，放弃失败的编辑前确认', async ({ page, service }) => {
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
  await page.route(service.url + '/api/schedule/template', route => route.fulfill({
    status: 403,
    contentType: 'application/problem+json',
    json: { type: 'urn:planloom:problem:request-rejected', code: 'REQUEST_REJECTED', status: 403, title: '作息暂未保存。' },
  }), { times: 1 });
  await page.clock.install();
  await page.getByRole('button', { name: '采用建议' }).click();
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
  const editPreserved = {
    path: new URL(page.url()).pathname,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    navBackground: await page.locator('.topbar').evaluate(element => {
      for (let layer: Element | null = element; layer; layer = layer.parentElement) {
        const color = getComputedStyle(layer).backgroundColor;
        if (color !== 'rgba(0, 0, 0, 0)') return color;
      }
      return 'transparent';
    }),
    canRetry: await page.getByRole('button', { name: '重试此编辑' }).isEnabled(),
  };
  await rules.click();
  await leave.getByRole('button', { name: '放弃并离开' }).click();
  await page.waitForURL('**/rules');
  const left = new URL(page.url()).pathname;
  expect(JSON.stringify({ initial, failureToast, confirmation, editPreserved, left }, null, 2) + '\n')
    .toMatchSnapshot('schedule-read-error-and-leave.json');
});

test('首次打开仍未配置，主动启用空白作息后读回零预算', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  await page.getByRole('link', { name: '前往作息配置', exact: true }).click();
  await page.getByText('未配置', { exact: true }).waitFor();
  const effective = async () => (await data('GET', '/schedule/effective?from=2026-11-20&to=2026-11-20')).days[0];
  const describe = (day: { configured: boolean; budget: { allocatableMinutes: number | null } }) =>
    ({ configured: day.configured, budget: day.budget.allocatableMinutes });
  const before = describe(await effective());
  const saveControls = await page.getByRole('button', { name: '保存作息', exact: true }).count();
  await page.getByRole('button', { name: '启用空白作息' }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('已保存', { exact: true }).waitFor();
  const after = describe(await effective());
  const template = (await data('GET', '/schedule')).template;
  expect(JSON.stringify({ before, saveControls, after, slots: template.baseSlots }, null, 2) + '\n')
    .toMatchSnapshot('schedule-enable-blank.json');
});

for (const delivered of [false, true]) {
  test(delivered ? '回执丢失后核实已提交的编辑，保留后续配置'
    : '未送达的作息编辑读回后按同一请求重试', async ({ page, service }) => {
    const { data } = await goalTestSession(page, service);
    await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] });
    await page.goto(service.url + '/schedule');
    await page.getByRole('button', { name: '基础模板 16:00 – 17:00 未安排' }).click();
    const editor = page.getByRole('dialog', { name: '编辑作息格子' });
    await editor.getByRole('button', { name: '工作', exact: true }).click();
    const requests: { key: string; body: string | null }[] = [];
    let writtenVersion: string | undefined;
    await page.route('**/api/schedule/template', async route => {
      requests.push({ key: route.request().headers()['idempotency-key'], body: route.request().postData() });
      if (requests.length === 1) {
        if (delivered) {
          const reply = await route.fetch();
          writtenVersion = (await reply.json()).data.versionId;
        }
        await route.abort('failed');
      } else await route.continue();
    });
    await editor.getByRole('button', { name: '完成编辑' }).click();
    const readBack = page.getByRole('button', { name: '读回作息', exact: true });
    const getTemplate = async () => (await data('GET', '/schedule')).template;
    await readBack.waitFor();
    const versionAfterDisconnect = (await getTemplate()).version.versionId;
    if (delivered) {
      const tags = (await data('GET', '/activity-tags')).items as { builtinCode: string; activityTagId: string }[];
      await data('PUT', '/schedule/template', { baseSlots: [{
        startTime: '18:00', endTime: '19:00', activityTagId: tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId,
        fixedOccupied: false,
      }], weekdayOverrides: [] });
    }
    const versionBeforeReadBack = (await getTemplate()).version.versionId;
    await page.reload();
    await readBack.waitFor();
    const pending = await page.getByRole('region', { name: '保存作息' }).ariaSnapshot();
    await readBack.click();
    if (!delivered) await page.getByRole('button', { name: '按原请求重试', exact: true }).click();
    await page.getByText('已保存', { exact: true }).waitFor();
    const final = await getTemplate();
    const evidence = {
      pending, attempts: requests.length,
      originalWriteObserved: !!writtenVersion && versionAfterDisconnect === writtenVersion,
      sameRequest: requests.length === 2 && JSON.stringify(requests[0]) === JSON.stringify(requests[1]),
      sameVersionAfterReadBack: final.version.versionId === versionBeforeReadBack,
      slots: final.baseSlots.map(({ startTime, endTime }: { startTime: string; endTime: string }) => [startTime, endTime]),
    };
    expect(JSON.stringify(evidence, null, 2) + '\n')
      .toMatchSnapshot(delivered ? 'schedule-lost-receipt.json' : 'schedule-pending-retry.json');
  });
}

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
