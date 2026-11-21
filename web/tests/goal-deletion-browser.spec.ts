import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, type Locator } from '@playwright/test';
import { test } from './isolated-server';
import { componentEvidence } from './visual-evidence';

const formalPixelLimit = 7_000;
const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
const captures = {
  phase: { name: '阶段永久删除被拒绝', width: 440, height: 288 },
  milestone: { name: '里程碑永久删除预览', width: 520, height: 338 },
};

test('目标详情读回删除阻断和文字残留，显式确认且关闭恢复焦点', async ({ page, service }, info) => {
  await service.setClock('2026-11-03T12:00:00Z');
  await page.goto(service.url + '/setup');
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByRole('button', { name: '确认创建' }).click();
  await page.waitForURL(/\/day\//);
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  async function write(path: string, data?: object, headers: Record<string, string> = mcp, method = 'POST') {
    const response = await page.request.fetch(service.url + '/api/' + path, {
      method, headers: { ...headers, 'Idempotency-Key': randomUUID() }, data,
    });
    if (!response.ok()) throw new Error(await response.text());
    return (await response.json()).data;
  }
  const target = await write('goals', {
    name: 'Java 后端',
    phases: [{ clientRef: 'project', name: '项目实践', exitConditions: [{ content: '接口实现' }] }],
    milestones: [{ clientRef: 'mysql', name: '完成 50 道 MySQL 面试题', conditions: [{ content: '完成练习' }] }],
  });
  const goalId = target.goal.goal.goalId;
  const phase = target.goal.phases[0];
  for (const name of ['实现订单接口', '编写订单服务单元测试', '订单服务接口文档']) {
    await write('tasks', { name, attributions: [{ goalId, phaseId: phase.phaseId }] });
  }
  const start = await write('goals/' + goalId + '/phase-switches', {
    baseVersion: 0, startPhaseIds: [phase.phaseId], completePhaseIds: [],
  });
  await write('pending-changes/' + start.pendingChangeId + '/confirm', undefined, web);
  await write('outcome-conditions/' + phase.exitConditions[0].conditionId + '/evidence',
    { baseVersion: 0, content: '接口已验证' }, web, 'PUT');
  await write('decisions', {
    question: '何时投递简历', status: 'CONFIRMED', conclusion: '……完成 50 道 MySQL 面试题后再开始投递简历。',
  });

  const layout = [];
  const formal = [];
  async function measure(kind: keyof typeof captures, dialog: Locator) {
    const variant = captures[kind];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => document.fonts.ready);
      const bounds = await dialog.boundingBox();
      if (!bounds) throw new Error('浮层未打开');
      const left = Math.round(bounds.x);
      const top = Math.round(bounds.y);
      const designLeft = (viewport.width - variant.width) / 2;
      const designTop = (viewport.height - variant.height) / 2;
      const folder = viewport.width === 1440 ? 'formal' : 'narrow-formal';
      const path = new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
        + '/goal-detail_变体_' + variant.name + '.png', import.meta.url);
      const result = await componentEvidence(info, variant.name + '-' + viewport.width,
        await page.screenshot({ animations: 'disabled' }), await readFile(path),
        { left, top, right: left + variant.width, bottom: top + variant.height },
        { left: designLeft, top: designTop, right: designLeft + variant.width, bottom: designTop + variant.height });
      const overflow = await dialog.evaluate(node => [document.documentElement.scrollWidth - document.documentElement.clientWidth,
        node.scrollWidth - node.clientWidth]);
      layout.push({ kind, viewport: viewport.width, width: Math.round(bounds.width), overflow });
      formal.push({ kind, viewport: viewport.width, withinTolerance: result.differingPixels <= formalPixelLimit });
    }
  }
  function activeLabel() {
    return page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent;
    });
  }

  await page.goto(service.url + '/goals/' + goalId);
  await page.getByRole('button', { name: /项目实践/ }).click();
  const phaseEntry = page.getByRole('button', { name: '永久删除阶段「项目实践」' });
  await phaseEntry.click();
  const blocked = page.getByRole('dialog', { name: '不能永久删除阶段「项目实践」' });
  await blocked.getByText('阶段切换', { exact: false }).first().waitFor();
  await measure('phase', blocked);
  const blockerGroups = await blocked.locator('.goal-deletion-group h3').allTextContents();
  const blockedButtons = await blocked.locator('footer').getByRole('button').allTextContents();
  await blocked.getByRole('button', { name: '知道了' }).click();
  await blocked.waitFor({ state: 'hidden' });
  const phaseRestored = await activeLabel();
  await page.getByRole('dialog', { name: '项目实践' }).getByRole('button', { name: '关闭' }).click();

  const milestoneEntry = page.getByRole('button', { name: '里程碑「完成 50 道 MySQL 面试题」更多操作' });
  const menuItem = page.getByRole('menuitem', { name: '永久删除' });
  await milestoneEntry.click();
  await menuItem.click();
  const dialog = page.getByRole('dialog', { name: '永久删除里程碑「完成 50 道 MySQL 面试题」？' });
  const snippet = dialog.getByText('「……完成 50 道 MySQL 面试题后再开始投递简历。」', { exact: true });
  await snippet.waitFor();
  await measure('milestone', dialog);
  const previewText = await snippet.textContent();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  const milestoneRestored = await activeLabel();
  await milestoneEntry.click();
  await menuItem.click();
  await dialog.getByRole('button', { name: '永久删除', exact: true }).click();
  const notice = page.getByRole('status').filter({ hasText: '已永久删除里程碑' });
  await notice.waitFor();
  await milestoneEntry.waitFor({ state: 'hidden' });
  const deletedFocus = await activeLabel();

  expect(JSON.stringify({ layout, blockerGroups, blockedButtons, phaseRestored, previewText, milestoneRestored,
    status: await notice.textContent(), deletedFocus }, null, 2) + '\n').toMatchSnapshot('goal-deletion-browser.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('goal-deletion-formal.json');
  }
});
