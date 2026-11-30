import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';
import { codexInstall, stageCodex } from './integration-fixture';
import { compareBaselineScreenshots, componentEvidence } from './visual-evidence';
import type { PlanningSpaceVO } from '../src/features/setup/types/setup';
import type { RelocationVO } from '../src/features/setup/types/setup';

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];

async function overflow(page: Page, state: string, sizes = viewports) {
  const results = [];
  for (const viewport of sizes) {
    await page.setViewportSize(viewport);
    results.push({ state, width: viewport.width,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) });
  }
  return results;
}

async function readDialog(dialog: Locator, base: string) {
  return (await dialog.ariaSnapshot()).replaceAll(base, '<隔离目录>');
}

function locationForm(page: Page) {
  return page.getByRole('dialog', { name: '更换规划空间位置' });
}

async function businessDateLayout(panel: Locator) {
  const controls = await panel.getByRole('combobox').evaluateAll(elements => elements.map(element => {
    const control = element as HTMLInputElement | HTMLSelectElement;
    const box = (control.closest('[data-slot="input-group"]') ?? control).getBoundingClientRect();
    const label = control.labels?.[0];
    const formTop = control.closest('form')!.getBoundingClientRect().top;
    return {
      label: label?.textContent,
      labelAbove: Boolean(label && label.getBoundingClientRect().bottom <= box.top),
      width: Math.round(box.width),
      top: Math.round(box.top - formTop),
      bottom: Math.round(box.bottom - formTop),
    };
  }));
  const [zone, boundary] = controls;
  return {
    controls,
    sideBySide: zone.top === boundary.top && zone.width > boundary.width,
    stacked: zone.bottom <= boundary.top,
    focused: await panel.evaluate(element => element.contains(document.activeElement)),
    legacyTriggers: await panel.getByRole('button', { name: /^(业务时区|日界)/ }).count(),
    legacySummary: await panel.getByText('当前业务日', { exact: true }).count(),
    draftActions: await panel.getByRole('button', { name: /^(取消|保存)$/ }).count(),
  };
}

test.describe('当前设置默认画板', () => {
  test.use({ initialClock: '2026-11-23T04:00:00Z' });

  test('在两个视口对照 PNG 基线检查默认布局和零横向溢出', async ({ page, service }, info) => {
    const codex = await stageCodex(service);
    await codex.trust();
    await symlink(resolve(process.env.PLANLOOM_TEST_JAR!), join(service.home, 'server.jar'));
    await writeFile(join(service.home, 'integration-programs.json'),
      JSON.stringify({ node: process.execPath, codex: '/usr/bin/true', claude: '/usr/bin/true' }));
    await prepareWorkspace(page, service.url);
    const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN');
    if (!cookie) throw new Error('隔离服务未设置 CSRF Cookie');
    const install = await page.request.post(service.url + '/api/integrations/install', {
      headers: { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) },
      data: codexInstall(codex.project),
    });
    if (!install.ok()) throw new Error('隔离安装准备失败：' + install.status());

    await page.goto(service.url + '/settings');
    await page.getByRole('navigation', { name: '主导航' }).waitFor();
    const businessDate = page.getByRole('region', { name: '业务日期', exact: true });
    const timeZone = businessDate.getByRole('combobox', { name: '业务时区', exact: true });
    await timeZone.and(page.locator(':not([aria-busy="true"])')).waitFor();
    await businessDate.getByRole('combobox', { name: '日界（整点）', exact: true }).waitFor();
    await page.getByRole('button', { name: '重新安装 Codex 集成' }).waitFor();
    await page.getByRole('radio', { name: '手动启动', exact: true }).waitFor();
    await page.getByRole('button', { name: '更换位置', exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    if (compareBaselineScreenshots) {
      const evidence = [];
      for (const viewport of viewports) {
        const { width, height } = viewport;
        await page.setViewportSize(viewport);
        const reference = await readFile(new URL(`../../docs/design/frontend/exports/settings-${width}.png`, import.meta.url));
        const actual = await page.screenshot({ animations: 'disabled' });
        const label = `settings-P1-${width}`;
        const full = { right: width, bottom: height };
        await componentEvidence(info, label, actual, reference, full, full);

        // 分类导航和日期控件沿用既有布局，归档画板中对应区域位于原页标题下方。
        const left = (width - 1120) / 2 - 8;
        const region = { left, right: left + 1136, top: 82, bottom: 200 };
        const referenceRegion = { ...region, top: region.top + 48, bottom: region.bottom + 48 };
        const shiftPixels = 4;
        const toleratedPixels = 100;
        const layout = await componentEvidence(info, label + '-布局', actual, reference, region, referenceRegion);
        const shifted = await componentEvidence(info, label + '-偏移校准', actual, reference,
          { ...region, left: region.left + shiftPixels, right: region.right + shiftPixels }, referenceRegion);
        evidence.push({ viewport, region, toleratedPixels, shiftPixels,
          pixels: layout.differingPixels, totalPixels: layout.totalPixels,
          withinTolerance: layout.differingPixels <= toleratedPixels,
          shiftedPixels: shifted.differingPixels, deliberateShiftRejected: shifted.differingPixels > toleratedPixels,
          dividerRows: await page.locator('.settings-sections .details-list > div').evaluateAll(rows => rows.filter(row => {
            const style = getComputedStyle(row);
            return style.borderBlockStartWidth !== '0px' || style.borderBlockEndWidth !== '0px';
          }).length),
          overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
          businessDate: await businessDateLayout(businessDate) });
      }
      expect(JSON.stringify(evidence, null, 2) + '\n').toMatchSnapshot('settings-p1-visual.json');
    }

    const responsiveBusinessDate = [];
    const alignment = [];
    const integrationSurfaces = [];
    const integration = page.getByRole('region', { name: 'AI 集成', exact: true });
    const sharedPanel = integration.locator('.integration-panel');
    const compatibilityHint = integration.getByRole('button', { name: '兼容性未验证', exact: true });
    const copy = page.getByRole('button', { name: '复制完整项目目录', exact: true });
    const edit = page.getByRole('button', { name: /^编辑项目目录/ });
    const directory = page.getByRole('textbox', { name: '项目目录', exact: true });
    const actions = {
      directoryCopy: copy,
      codexInstall: page.getByRole('button', { name: '重新安装 Codex 集成', exact: true }),
      claudeInstall: page.getByRole('button', { name: '安装 Claude Code 集成', exact: true }),
      serviceDiagnostics: page.getByRole('button', { name: '服务诊断', exact: true }),
      runtime: page.getByRole('radiogroup', { name: '启动方式', exact: true }),
      changeLocation: page.getByRole('button', { name: '更换位置', exact: true }),
    };
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url });
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      responsiveBusinessDate.push({ width, ...await businessDateLayout(businessDate) });
      const edges = await Promise.all(Object.entries(actions).map(async ([name, action]) => [name,
        await action.evaluate(control => {
          const panel = control.closest('.integration-panel, .runtime-panel, .settings-space-panel')!;
          const right = control.getBoundingClientRect().right;
          const innerBorder = panel.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(panel).borderRightWidth);
          return { right, innerBorder, inset: innerBorder - right };
        }),
      ] as const));
      const surface = await sharedPanel.evaluate(panel => {
        const surfaceStyle = (element: Element) => {
          const style = getComputedStyle(element);
          return [style.backgroundColor, style.borderBlockStart, style.borderRadius].join(' / ');
        };
        const rows = [...panel.querySelectorAll('.integration-directory-row, .integration-client-row')].map(row => {
          const style = getComputedStyle(row);
          const statusBorder = getComputedStyle(row, '::before');
          return {
            row: row.getAttribute('aria-label') ?? '项目目录',
            tone: row.getAttribute('data-tone'),
            borders: [style.borderBlockStartWidth, style.borderBlockEndWidth, style.borderInlineStartWidth, style.borderInlineEndWidth],
            statusBorder: statusBorder.content === 'none' ? null : statusBorder.borderBlockStart,
          };
        });
        return {
          surface: surfaceStyle(panel),
          matchesRuntime: surfaceStyle(panel) === surfaceStyle(document.querySelector('.runtime-panel')!),
          rows,
        };
      });
      const displayedPath = await edit.innerText();
      const [hintBox, installBox] = await Promise.all([compatibilityHint.boundingBox(), actions.claudeInstall.boundingBox()]);
      integrationSurfaces.push({ width, ...surface,
        shortPath: displayedPath.endsWith('/' + basename(codex.project)) && displayedPath !== codex.project,
        compatibilityHint: hintBox !== null,
        claudeActionsInLine: Boolean(hintBox && installBox
          && hintBox.y < installBox.y + installBox.height && installBox.y < hintBox.y + hintBox.height),
      });
      await page.screenshot({ path: info.outputPath(`settings-alignment-${width}.png`), fullPage: true, animations: 'disabled' });
      await copy.click();
      await integration.getByText('已复制', { exact: true }).waitFor();
      const copiedFullPath = await page.evaluate(() => navigator.clipboard.readText()) === codex.project;
      await edit.press('Enter');
      const editing = await directory.evaluate(input => {
        const form = input.closest('form')!;
        const panel = form.closest('.integration-directory-row')!.getBoundingClientRect();
        return {
          controlsFit: [...form.querySelectorAll('input, button')].every(control => {
            const box = control.getBoundingClientRect();
            return box.left >= panel.left && box.right <= panel.right && box.top >= panel.top && box.bottom <= panel.bottom;
          }),
          inputWidth: Math.round(input.getBoundingClientRect().width),
          overflow: form.scrollWidth - form.clientWidth,
          pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      const opensFullPath = await directory.inputValue() === codex.project;
      await directory.press('Escape');
      await edit.and(page.locator(':focus')).waitFor();
      alignment.push({ width,
        rowInnerEdges: [...new Set(edges.map(([, edge]) => edge.innerBorder))],
        actionEdges: [...new Set(edges.map(([, edge]) => edge.right))],
        insets: Object.fromEntries(edges.map(([name, edge]) => [name, edge.inset])),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        copiedFullPath, opensFullPath, editing,
      });
    }
    expect(JSON.stringify(responsiveBusinessDate, null, 2) + '\n').toMatchSnapshot('settings-business-date-responsive.json');
    expect(JSON.stringify(alignment, null, 2) + '\n').toMatchSnapshot('settings-action-alignment.json');
    expect(JSON.stringify(integrationSurfaces, null, 2) + '\n').toMatchSnapshot('settings-integration-panel.json');
  });
});

test('更换位置校验目标与完整删除路径，稍后可从同一入口重开并取消', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/setup');
  const target = join(service.userHome, 'replacement');
  const form = locationForm(page);
  const change = page.getByRole('button', { name: '更换位置', exact: true });
  const cancel = form.getByRole('button', { name: '取消', exact: true });
  const submit = form.getByRole('button', { name: '确认更换' });
  await change.click();
  const actionVariants = await form.getByRole('button', { name: /^(取消|确认更换)$/ }).evaluateAll(buttons =>
    buttons.map(button => ({ name: button.textContent, variant: button.getAttribute('data-variant'),
      fill: getComputedStyle(button).backgroundColor })));
  await form.getByRole('textbox', { name: '新位置' }).fill(service.workspace);
  await submit.click();
  const invalidTarget = page.getByRole('alertdialog');
  await invalidTarget.waitFor();
  const invalid = await readDialog(invalidTarget, service.userHome);
  await invalidTarget.getByRole('button', { name: '关闭' }).click();
  await form.getByRole('textbox', { name: '新位置' }).fill(target);
  await form.getByRole('radio', { name: '在新位置新建空规划空间' }).check();
  await form.getByRole('checkbox', { name: '同时删除旧目录' }).check();
  await submit.click();
  const removal = page.getByRole('alertdialog', { name: '将永久删除旧目录', exact: true });
  await removal.waitFor();
  await page.keyboard.press('Escape');
  await submit.and(form.locator(':focus')).waitFor();
  const fastEscape = await form.getByRole('textbox', { name: '新位置' }).inputValue();
  await submit.click();
  await removal.waitFor();
  const danger = await readDialog(removal, service.userHome);
  const cancelFocused = await removal.getByRole('button', { name: '取消', exact: true })
    .evaluate(button => document.activeElement === button);
  const deleteButton = removal.getByRole('button', { name: '永久删除', exact: true });
  const confirmation = removal.getByRole('textbox', { name: '旧目录完整路径', exact: true });
  await confirmation.fill(service.workspace + '/');
  const blockedBeforeConfirmation = await deleteButton.isDisabled();
  const layout = await overflow(page, '完整路径确认', [...viewports, { width: 390, height: 844 }]);
  await page.keyboard.press('Escape');
  await removal.waitFor({ state: 'hidden' });
  await submit.and(form.locator(':focus')).waitFor();
  const afterEscape = {
    pending: (await service.readWorkspace()).pendingRelocation ?? null,
    focus: await submit.and(form.locator(':focus')).textContent(),
  };
  await submit.click();
  await confirmation.fill(service.workspace);
  const release = Promise.withResolvers<void>();
  await page.route('**/api/settings/planning-space/relocation', async route => {
    if (route.request().method() === 'POST') await release.promise;
    await route.continue();
  });
  const response = page.waitForResponse(response => response.url().endsWith('/relocation') && response.request().method() === 'POST');
  await deleteButton.click();
  let whileSubmitting: { visible: boolean; confirmDisabled: boolean };
  try {
    await page.keyboard.press('Escape');
    await removal.locator('form[aria-busy="true"]').waitFor();
    whileSubmitting = { visible: await removal.isVisible(), confirmDisabled: await deleteButton.isDisabled() };
  } finally {
    release.resolve();
  }
  const restartPrompt = page.getByRole('dialog', { name: '现在重启 Planloom？' });
  await restartPrompt.waitFor();
  const prompt = await readDialog(restartPrompt, service.userHome);
  const submitted = (await response).request().postDataJSON() as RelocationVO & { confirmation: string };
  await restartPrompt.getByRole('button', { name: '稍后' }).click();
  const card = page.getByRole('region', { name: '数据存储', exact: true });
  const afterLater = {
    pendingStillOnServer: (await service.readWorkspace()).pendingRelocation?.directory === target,
    visible: (await card.ariaSnapshot()).replaceAll(service.userHome, '<隔离目录>'),
  };
  await change.click();
  const scheduled = page.getByRole('dialog', { name: '已安排更换' });
  await scheduled.waitFor();
  const reopened = await readDialog(scheduled, service.userHome);
  await scheduled.getByRole('button', { name: '取消更换' }).click();
  await form.waitFor();
  const afterCancel = { form: await readDialog(form, service.userHome),
    pending: (await service.readWorkspace()).pendingRelocation ?? null };
  await form.getByRole('textbox', { name: '新位置' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await cancel.and(page.locator(':focus')).waitFor();
  const cancelFocusVisible = await cancel.evaluate(button => button.matches(':focus-visible'));
  await page.keyboard.press('Enter');
  await change.and(page.locator(':focus')).waitFor();
  await card.getByRole('button', { name: /^查看规划空间本地路径/ }).click();
  const paths = page.getByRole('dialog', { name: '本地路径', exact: true });
  const details = await paths.ariaSnapshot();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url });
  await paths.getByRole('button', { name: '复制数据库文件', exact: true }).click();
  await paths.getByRole('status').filter({ hasText: '已复制' }).waitFor();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(JSON.stringify({
    settingsPath: new URL(page.url()).pathname + new URL(page.url()).search,
    actionVariants, invalid, fastEscape: fastEscape.replace(service.userHome, '<隔离目录>'),
    blockedBeforeConfirmation, cancelFocused, danger, layout, afterEscape, whileSubmitting, prompt, afterLater,
    reopened, cancelFocusVisible,
    submitted: { mode: submitted.mode, deleteOldDirectory: submitted.deleteOldDirectory,
      targetMatches: submitted.directory === target, fullPathMatches: submitted.confirmation === service.workspace },
    afterCancel, details: details.replaceAll(service.userHome, '<隔离目录>'),
    copiedDatabasePath: clipboard === (await service.readWorkspace()).database.path,
  }, null, 2) + '\n').toMatchSnapshot('settings-relocation.json');
});

test('重启明确失败后可重新提交，断开连接后只读回健康状态并等待新的进程', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const original = (await service.health()).pid;
  const target = join(service.userHome, 'replacement');
  const retained = join(service.workspace, 'notes.txt');
  await writeFile(retained, '用户文件');
  let posts = 0;
  let healthReads = 0;
  let disconnected = false;
  await page.route('**/api/health', route => {
    healthReads++;
    return disconnected ? route.abort() : route.continue();
  });
  await page.route('**/api/settings/runtime/restart', async route => {
    posts++;
    if (posts === 1) {
      return route.fulfill({ status: 500, contentType: 'application/problem+json',
        json: { type: 'urn:planloom:problem:service-restart-failed', status: 500, title: '服务重启失败',
          code: 'SERVICE_RESTART_FAILED', detail: '无法准备本地服务重启。' } });
    }
    disconnected = true;
    return route.abort();
  });
  await page.goto(service.url + '/settings?category=data');
  const change = page.getByRole('button', { name: '更换位置', exact: true });
  await change.click();
  const form = locationForm(page);
  await form.getByRole('textbox', { name: '新位置' }).fill(target);
  const scheduledResponse = page.waitForResponse(response => response.url().endsWith('/relocation') && response.request().method() === 'POST');
  await form.getByRole('button', { name: '确认更换' }).click();
  const request = (await scheduledResponse).request().postDataJSON() as RelocationVO;
  const restartPrompt = page.getByRole('dialog', { name: '现在重启 Planloom？' });
  await restartPrompt.getByRole('button', { name: '现在重启' }).click();
  const failed = page.getByRole('alertdialog', { name: '重启失败' });
  await failed.waitFor();
  const failure = await readDialog(failed, service.userHome);
  await failed.getByRole('button', { name: '重试' }).click();
  const retry = page.getByRole('button', { name: '立即重试', exact: true });
  await retry.waitFor();
  const waiting = {
    offline: await page.getByText('连接已断开，页面暂为只读。', { exact: true }).count(),
    writesDisabled: await change.isDisabled(),
  };
  disconnected = false;
  const beforeRetry = healthReads;
  const checked = page.waitForResponse(response => response.url().endsWith('/api/health') && response.ok());
  await retry.click();
  await checked;
  const sameProcess = { restartPosts: posts, retriedHealth: healthReads > beforeRetry,
    samePid: (await service.health()).pid === original, stillWaiting: await retry.isVisible() };
  disconnected = true;
  await service.restartInitialized();
  const replacementHealth = await service.health();
  disconnected = false;
  await page.getByText('~/replacement', { exact: true }).waitFor();
  await retry.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '已连接，刷新状态', exact: true }).waitFor();
  expect(JSON.stringify({
    move: { mode: request.mode, deleteOldDirectory: request.deleteOldDirectory },
    failure, waiting, sameProcess,
    recovered: { newPid: replacementHealth.pid !== original, status: replacementHealth.status,
      target: (await service.readWorkspace()).directory === target, userFile: await readFile(retained, 'utf8'),
      restartPosts: posts, route: new URL(page.url()).pathname, writingDisabled: await change.isDisabled() },
  }, null, 2) + '\n').toMatchSnapshot('settings-restart.json');
});

test('重启请求未送达时，同一进程在超时后读回规划空间并恢复操作', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const original = await service.health();
  const target = join(service.userHome, 'still-pending');
  let posts = 0;
  await page.route('**/api/settings/runtime/restart', route => {
    posts++;
    return route.abort();
  });
  await page.clock.install();
  await page.goto(service.url + '/settings?category=data');
  const change = page.getByRole('button', { name: '更换位置', exact: true });
  await change.click();
  const form = locationForm(page);
  await form.getByRole('textbox', { name: '新位置' }).fill(target);
  await form.getByRole('button', { name: '确认更换' }).click();
  await page.getByRole('dialog', { name: '现在重启 Planloom？' }).getByRole('button', { name: '现在重启' }).click();
  const retry = page.getByRole('button', { name: '立即重试', exact: true });
  await retry.waitFor();
  const beforeTimeout = { writesDisabled: await change.isDisabled(), restartPosts: posts };

  const readback = page.waitForResponse(response => response.url().endsWith('/api/settings/planning-space')
    && response.request().method() === 'GET' && response.ok(), { timeout: 8000 });
  await page.clock.fastForward(10_001);
  const refreshed = (await (await readback).json()).data as PlanningSpaceVO;
  const incomplete = page.getByRole('alertdialog', { name: '本地服务尚未重启' });
  await incomplete.waitFor();
  const feedback = await readDialog(incomplete, service.userHome);
  await incomplete.getByRole('button', { name: '关闭' }).click();
  await change.click();
  const pending = page.getByRole('dialog', { name: '已安排更换' });
  await pending.waitFor();
  expect(JSON.stringify({
    beforeTimeout, feedback, retryHidden: !await retry.isVisible(), restartPosts: posts,
    samePid: (await service.health()).pid === original.pid, locationUnchanged: refreshed.directory === service.workspace,
    pendingMatches: refreshed.pendingRelocation?.directory === target, pending: await readDialog(pending, service.userHome),
  }, null, 2) + '\n').toMatchSnapshot('settings-restart-old-process.json');
});

for (const action of ['取消更换', '现在重启'] as const) {
  test(`同一进程拒绝对已被替换的规划空间安排${action}`, async ({ page, browser, service }) => {
    await prepareWorkspace(page, service.url);
    const before = await service.health();
    const originalDatabase = (await service.readWorkspace()).database.path;
    const oldTarget = join(service.userHome, 'original-relocation');
    const newTarget = join(service.userHome, 'latest-relocation');
    const settings = service.url + '/settings?category=data';
    const relocation = '/api/settings/planning-space/relocation';
    const change = (tab: Page) => tab.getByRole('button', { name: '更换位置', exact: true });
    const pending = (tab: Page) => tab.getByRole('dialog', { name: '已安排更换', exact: true });
    const restart = (tab: Page) => tab.getByRole('dialog', { name: '现在重启 Planloom？', exact: true });

    async function schedule(tab: Page, target: string) {
      const form = locationForm(tab);
      await form.getByRole('textbox', { name: '新位置', exact: true }).fill(target);
      const submitted = tab.waitForResponse(response => response.url().endsWith(relocation) && response.request().method() === 'POST');
      await form.getByRole('button', { name: '确认更换' }).click();
      const response = await submitted;
      const body = await response.json();
      return { status: response.status(), id: body.data.pendingRelocation?.id as string | undefined };
    }

    await page.goto(settings);
    await change(page).click();
    const old = await schedule(page, oldTarget);
    if (!old.id) throw new Error('候选包未提供搬迁标识，不能发送旧确认的重启请求');
    if (action === '取消更换') {
      await restart(page).getByRole('button', { name: '稍后' }).click();
      await change(page).click();
      await pending(page).getByText(oldTarget, { exact: true }).waitFor();
    }

    const otherContext = await browser.newContext();
    try {
      const other = await otherContext.newPage();
      await other.goto(settings);
      await change(other).click();
      await pending(other).getByText(oldTarget, { exact: true }).waitFor();
      const cancelled = other.waitForResponse(response => response.url().endsWith(relocation) && response.request().method() === 'DELETE');
      await pending(other).getByRole('button', { name: '取消更换', exact: true }).click();
      const cancelledStatus = (await cancelled).status();
      const latest = await schedule(other, newTarget);
      await restart(other).getByRole('button', { name: '稍后' }).click();

      const stalePath = action === '取消更换' ? relocation : '/api/settings/runtime/restart';
      const staleMethod = action === '取消更换' ? 'DELETE' : 'POST';
      const result = page.waitForResponse(response => response.url().endsWith(stalePath) && response.request().method() === staleMethod);
      const stale = action === '取消更换' ? pending(page) : restart(page);
      await stale.getByRole('button', { name: action, exact: true }).click();
      const response = await result;
      const body = await response.json();
      const notice = page.getByRole('alertdialog', { name: '规划空间更换安排已变更，请核对当前安排。', exact: true });
      await notice.getByText(newTarget, { exact: true }).waitFor();
      const visibleTarget = await notice.getByText(newTarget, { exact: true }).isVisible();
      await notice.getByRole('button', { name: action === '取消更换' ? '关闭' : '查看更换安排', exact: true }).click();
      await pending(page).getByText(newTarget, { exact: true }).waitFor();
      const final = await service.readWorkspace();
      expect(JSON.stringify({ oldStatus: old.status, cancelledStatus, newStatus: latest.status,
        distinctIds: !!latest.id && latest.id !== old.id, rejected: response.status(), code: body.code,
        sentOriginalId: response.request().headers()['x-planloom-relocation-id'] === old.id,
        samePid: (await service.health()).pid === before.pid, sameDatabase: final.database.path === originalDatabase,
        keptNewTarget: final.pendingRelocation?.id === latest.id && final.pendingRelocation?.directory === newTarget,
        visibleTarget,
      }, null, 2) + '\n').toMatchSnapshot(action === '取消更换' ? 'settings-relocation-stale-cancel.json' : 'settings-relocation-stale-restart.json');
    } finally {
      await otherContext.close();
    }
  });
}

test('四个规划空间状态徽章打开对象列表，云同步警告可直接更换位置', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const backup = join(service.workspace, 'backup.db');
  const failedTarget = join(service.userHome, 'replacement');
  await mkdir(failedTarget);
  await page.route('**/api/settings/planning-space', async route => {
    const response = await route.fetch({ headers: { ...route.request().headers(), 'Sec-Fetch-Site': 'same-origin' } });
    const envelope = await response.json() as { data: PlanningSpaceVO };
    Object.assign(envelope.data, {
      cloudSync: { state: 'SYNCED', provider: 'ICLOUD_DRIVE' },
      backupPath: backup, relocationFailure: '复制数据库失败，仍在原位置使用',
      relocationFailureTargetPath: failedTarget, status: 'UNAVAILABLE',
    });
    await route.fulfill({ response, json: envelope });
  });
  await page.goto(service.url + '/settings?category=data');
  const results = [];
  for (const badge of ['备份残留', '上次更换失败', '数据库不可用', '云同步目录']) {
    const pill = page.getByRole('button', { name: badge, exact: true });
    await pill.click();
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor();
    results.push({ badge, dialog: await readDialog(dialog, service.userHome) });
    if (badge === '云同步目录') {
      await dialog.getByRole('button', { name: '更换位置' }).click();
      await locationForm(page).waitFor();
    } else {
      await dialog.getByRole('button', { name: '关闭' }).click();
    }
  }
  expect(JSON.stringify({ results, formOpened: await locationForm(page).isVisible() }, null, 2) + '\n')
    .toMatchSnapshot('settings-space-status.json');
});

test('等待重启超时后接受新进程的降级状态并读回失败的搬迁目标', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const oldHealth = await service.health();
  const target = join(service.userHome, 'occupied-after-schedule');
  let posts = 0;
  let replaceHealth = false;
  let connectionLost = false;
  await page.route('**/api/health', route => {
    if (replaceHealth) return route.continue();
    if (connectionLost) return route.abort();
    return route.fulfill({ json: { code: 'SUCCESS', message: '成功', data: oldHealth } });
  });
  await page.route('**/api/settings/runtime/restart', route => {
    posts++;
    return route.fulfill({ json: { code: 'SUCCESS', message: '成功', data: null } });
  });
  await page.clock.install();
  await page.goto(service.url + '/settings?category=data');
  const change = page.getByRole('button', { name: '更换位置', exact: true });
  await change.click();
  const form = locationForm(page);
  await form.getByRole('textbox', { name: '新位置' }).fill(target);
  await form.getByRole('button', { name: '确认更换' }).click();
  const prompt = page.getByRole('dialog', { name: '现在重启 Planloom？' });
  await prompt.waitFor();
  await mkdir(target);
  await writeFile(join(target, 'other.txt'), '用户文件');
  const health = page.waitForResponse(response => posts === 1 && response.url().endsWith('/api/health') && response.ok());
  await prompt.getByRole('button', { name: '现在重启' }).dblclick();
  await health;
  connectionLost = true;
  await page.clock.fastForward(10_001);
  const retry = page.getByRole('button', { name: '立即重试', exact: true });
  await retry.waitFor({ timeout: 15_000 });
  const afterTimeout = { restartPosts: posts, available: await retry.isVisible(),
    overflow: await overflow(page, '等待超时') };
  await service.restartInitialized();
  const afterReplacement = await service.withoutDatabase(async () => {
    const replacement = await service.health();
    replaceHealth = true;
    await retry.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: '数据库不可用' }).waitFor();
    await page.getByRole('button', { name: '上次更换失败' }).click();
    const alert = page.getByRole('alertdialog');
    await alert.waitFor();
    const data = await service.readWorkspace();
    return { pidChanged: replacement.pid !== oldHealth.pid, status: replacement.status,
      originalDirectory: data.directory === service.workspace, pending: data.pendingRelocation ?? null,
      restartPosts: posts, alert: await readDialog(alert, service.userHome) };
  });
  expect(JSON.stringify({ afterTimeout, afterReplacement }, null, 2) + '\n').toMatchSnapshot('settings-restart-timeout.json');
});
