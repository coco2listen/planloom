import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, type Locator } from '@playwright/test';
import { test } from './isolated-server';
import { componentEvidence } from './visual-evidence';

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
const formalPixelLimit = 7_000;

test('目标详情逐条记录、显示失效原因并撤回成果证明，保留里程碑达成', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByRole('button', { name: '确认创建' }).click();
  await page.waitForURL(/\/day\//);
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  const cookie = (await page.context().cookies()).find(entry => entry.name === 'XSRF-TOKEN')!;
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) };
  async function setup(path: string, values: object, headers = web) {
    const response = await page.request.post(service.url + '/api/' + path, {
      data: values, headers: { ...headers, 'Idempotency-Key': randomUUID() },
    });
    if (!response.ok()) throw new Error(await response.text());
    return (await response.json()).data;
  }
  const target = await setup('goals', {
    name: 'Java 后端', phases: [{ clientRef: 'base', name: '基础' }],
    milestones: [{ clientRef: 'jvm', phaseRef: 'base', name: '掌握 JVM 内存模型', conditions: [
      { content: '能讲清堆、栈、方法区与对象分配过程' }, { content: '完成一次内存泄漏排查练习' },
    ] }],
  }, mcp);
  const task = await setup('tasks', { name: '内存泄漏排查练习' }, mcp);
  const taskPath = 'tasks/' + task.taskId;
  const confirm = await setup(taskPath + '/complete/preview', { baseVersion: 0 });
  await setup(taskPath + '/complete', { baseVersion: 0, previewBasis: confirm.previewBasis });
  const milestone = page.locator('.goal-milestone');
  const first = milestone.locator('.goal-conditions li').nth(0);
  const second = milestone.locator('.goal-conditions li').nth(1);
  const visual: { state: string; viewport: number; overflow: number[]; withinTolerance: boolean }[] = [];
  async function compare(state: string, region: Locator, references: (width: number) => {
    url: URL; left: number; top: number; width: number; height: number;
  }, offset = { left: 0, top: 0 }) {
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => document.fonts.ready);
      const box = await region.boundingBox();
      if (!box) throw new Error('未看到成果证明区域');
      const { url, left, top, width, height } = references(viewport.width);
      const x = Math.round(box.x) + offset.left;
      const y = Math.round(box.y) + offset.top;
      const result = await componentEvidence(info, state + '-' + viewport.width, await page.screenshot({ animations: 'disabled' }),
        await readFile(url), { left: x, top: y, right: x + width, bottom: y + height },
        { left, top, right: left + width, bottom: top + height });
      const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ...Array.from(document.querySelectorAll('[role="dialog"]')).map(node => node.scrollWidth - node.clientWidth)]);
      visual.push({ state, viewport: viewport.width, overflow, withinTolerance: result.differingPixels <= formalPixelLimit });
    }
  }
  const board = (name: string) => new URL('./expected/outcome-evidence-' + name + '-board.png', import.meta.url);
  const example = await setup('goals', { name: '完成订单服务', milestones: [{
    clientRef: 'service', name: '完成订单服务', conditions: [{ content: '核心路径单元测试覆盖率不低于 80%' }],
  }] }, mcp);
  const exampleTask = await setup('tasks', { name: '编写订单服务单元测试' }, mcp);
  const examplePath = 'tasks/' + exampleTask.taskId;
  const examplePreview = await setup(examplePath + '/complete/preview', { baseVersion: 0 });
  await setup(examplePath + '/complete', { baseVersion: 0, previewBasis: examplePreview.previewBasis });
  await page.goto(service.url + '/goals/' + example.goal.goal.goalId);
  const form = page.getByRole('dialog', { name: '记录成果证明' });
  await page.getByRole('button', { name: '记录成果证明', exact: true }).click();
  await form.getByLabel('说明', { exact: true }).fill('订单服务核心路径单元测试覆盖率 83%，报告已生成');
  await form.getByLabel('链接（可选）').fill('https://');
  await form.getByLabel('本地路径（可选）').fill('~/projects/order-service/coverage/index.html');
  await form.getByLabel('引用已完成任务（可选）').selectOption({ label: '编写订单服务单元测试' });
  await form.getByLabel('说明', { exact: true }).focus();
  await compare('记录证明', form, () => ({ url: board('record'), left: 0, top: 0, width: 560, height: 560 }));

  await page.goto(service.url + '/goals/' + target.goal.goal.goalId);
  const button = () => first.getByRole('button', { name: '记录成果证明' });
  await button().click();
  await form.getByLabel('说明', { exact: true }).fill('整理了 JVM 内存模型笔记，能讲清对象从分配到回收的过程');
  await form.getByLabel('本地路径（可选）').fill('notes/jvm-memory.md');
  await page.keyboard.press('Escape');
  await form.waitFor({ state: 'hidden' });
  const focus = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return document.activeElement?.textContent;
  });
  await button().click();
  const restored = await form.getByLabel('说明', { exact: true }).inputValue();
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await first.getByText('notes/jvm-memory.md', { exact: true }).waitFor();
  const incomplete = await milestone.getByText('1 条成果条件缺少证明').textContent();

  await second.getByRole('button', { name: '记录成果证明' }).click();
  await form.getByLabel('说明', { exact: true }).fill('完成实验并复现了故障');
  await form.getByLabel('引用已完成任务（可选）').selectOption({ label: '内存泄漏排查练习' });
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await milestone.getByText('成果条件 2/2 条已有证明', { exact: true }).waitFor();
  await milestone.getByRole('button', { name: '确认达成', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '确认达成', exact: true }).click();
  await milestone.getByText('已达成', { exact: true }).waitFor();

  const undo = await setup(taskPath + '/undo-completion/preview', { baseVersion: 1 });
  await setup(taskPath + '/undo-completion', { baseVersion: 1, previewBasis: undo.previewBasis });
  await page.reload();
  const invalid = await second.getByText(/证明已失效：引用的任务/).textContent();
  const problem = await milestone.getByText('当前证明存在问题；已达成状态不会自动撤销').textContent();
  const progress = await page.locator('.goal-progress').getByText('1 / 共 1 · 已达成').textContent();
  await compare('证明失效', second, () => ({ url: board('invalid'), left: 28, top: 78, width: 520, height: 42 }), { left: 0, top: 3 });
  await first.getByRole('button', { name: '撤回证明' }).click();
  const withdraw = page.getByRole('dialog', { name: '撤回这条成果证明？' });
  const warning = await withdraw.getByText(/撤回后该条件变为缺少证明/).textContent();
  await compare('撤回证明', withdraw, width => ({
    url: new URL('../../.scratch/planloom-figma-ia/assets/review/' +
      (width === 1440 ? 'formal' : 'narrow-formal') + '/goal-detail_变体_撤回成果证明.png', import.meta.url),
    left: width === 1440 ? 460 : 423, top: width === 1440 ? 263 : 197, width: 520, height: 374,
  }));
  await withdraw.getByRole('button', { name: '撤回证明', exact: true }).click();
  await first.getByText('缺少成果证明', { exact: true }).waitFor();
  const modified = await milestone.getByText('证明在达成后有修改', { exact: true }).textContent();
  const layout = visual.map(({ state, viewport, overflow }) => ({ state, viewport, overflow }));
  expect(JSON.stringify({ focus, restored, incomplete, invalid, problem, progress, warning, modified, layout }, null, 2))
    .toMatchSnapshot('outcome-evidence-browser.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(visual.map(({ state, viewport, withinTolerance }) => ({ state, viewport, withinTolerance })), null, 2))
      .toMatchSnapshot('outcome-evidence-formal.json');
  }
});
