import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import type { GoalDetail } from '../src/features/goal/types/goal'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'
import { componentEvidence } from './visual-evidence'

test('记录中的说明可返回修改，引用的任务撤销后保留原证明和里程碑达成', async ({ page, service }, info) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const title = '掌握 JVM 内存模型'
  const label = '完成一次内存泄漏排查练习'
  const draft = '完成实验并复现了故障'
  const { goal } = await createGoal({ name: 'Java 后端', milestones: [
    { clientRef: 'jvm', name: title, conditions: [{ content: label }] },
  ] })
  const taskPath = '/tasks/' + await createTask({ name: '内存泄漏排查练习' })
  const preview = await data('POST', taskPath + '/complete/preview', { baseVersion: 0 })
  await data('POST', taskPath + '/complete', { baseVersion: 0, previewBasis: preview.previewBasis })
  await page.goto(service.url + '/goals/' + goal.goal.goalId)
  const milestone = page.getByRole('group', { name: title })
  const record = milestone.getByRole('button', { name: '记录成果证明' })
  const form = page.getByRole('dialog', { name: '记录成果证明' })

  await record.click()
  await form.getByLabel('说明', { exact: true }).fill(draft)
  await page.keyboard.press('Escape')
  await form.waitFor({ state: 'hidden' })
  const restoredFocus = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return document.activeElement?.textContent
  })
  await record.click()
  const restored = await form.getByLabel('说明', { exact: true }).inputValue()
  await form.getByRole('button', { name: '添加佐证' }).click()
  await form.getByLabel('引用已完成任务').selectOption({ label: '内存泄漏排查练习' })
  await form.getByRole('button', { name: '保存证明' }).click()
  await milestone.getByRole('button', { name: '查看证明' }).waitFor()
  await milestone.getByRole('button', { name: '确认达成' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '确认达成' }).click()
  await milestone.getByText('已达成', { exact: true }).waitFor()
  const undo = await data('POST', taskPath + '/undo-completion/preview', { baseVersion: 1 })
  await data('POST', taskPath + '/undo-completion', { baseVersion: 1, previewBasis: undo.previewBasis })
  await page.reload()
  const invalid = await milestone.getByText(/证明已失效：引用的任务/).innerText()
  const achieved = await milestone.getByText('已达成', { exact: true }).innerText()
  const layout = []
  const visual = []
  const reference = await readFile(new URL('./expected/outcome-evidence-invalid-board.png', import.meta.url))
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready)
    const condition = milestone.getByRole('listitem').filter({ hasText: label })
    const box = await condition.boundingBox()
    if (!box) throw new Error('未显示失效的成果证明条件')
    const x = Math.round(box.x)
    const y = Math.round(box.y) + 3
    const result = await componentEvidence(info, '证明失效-' + viewport.width, await page.screenshot({ animations: 'disabled' }),
      reference, { left: x, top: y, right: x + 520, bottom: y + 42 }, { left: 28, top: 78, right: 548, bottom: 120 })
    layout.push({ viewport: viewport.width, overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) })
    visual.push({ state: '证明失效', viewport: viewport.width, withinTolerance: result.differingPixels <= 7_000 })
  }
  await milestone.getByRole('button', { name: '查看证明' }).click()
  const proof = page.getByRole('dialog', { name: '成果证明' })
  const invalidProof = [await proof.getByText(draft).innerText(), await proof.getByText(/内存泄漏排查练习（已撤销完成确认）/).innerText()]
  expect(JSON.stringify({ restoredFocus, restored, invalid, achieved, invalidProof, layout }, null, 2) + '\n')
    .toMatchSnapshot('outcome-evidence-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(visual, null, 2)).toMatchSnapshot('outcome-evidence-formal.json')
  }
})

test('证明版本冲突显示原证明和当前证明，并在选择后提交原草稿', async ({ page, service }) => {
  const { createGoal, data } = await goalTestSession(page, service)
  const { goal } = await createGoal({ name: 'Java 后端', milestones: [
    { clientRef: 'jvm', name: '掌握 JVM 内存模型', conditions: [{ content: '说明 JVM 内存区域的用途' }] },
  ] })
  const [condition] = (goal as GoalDetail).milestones[0].conditions
  const proofPath = '/outcome-conditions/' + condition.conditionId + '/evidence'
  await data('PUT', proofPath, { baseVersion: condition.version, content: '最初的笔记', linkUrl: 'https://example.com/original' })
  await page.goto(service.url + '/goals/' + goal.goal.goalId)
  const trigger = page.getByRole('button', { name: '查看证明' })
  await trigger.click()
  await page.getByRole('dialog').getByRole('button', { name: '重新记录' }).click()
  const dialog = page.getByRole('dialog', { name: '重新记录成果证明' })
  const description = dialog.getByLabel('说明', { exact: true })
  await description.fill('我的草稿')
  await data('PUT', proofPath, { baseVersion: condition.version + 1, content: '另一处的新笔记', localPath: 'notes/jvm.md' })
  await dialog.getByRole('button', { name: '保存证明' }).click()
  const conflict = dialog.getByRole('alert')
  const contents = await conflict.getByText('另一处的新笔记', { exact: true }).innerText()
  const original = await conflict.getByText('最初的笔记', { exact: true }).innerText()
  const originalSource = await conflict.getByRole('link', { name: 'https://example.com/original' }).getAttribute('href')
  const currentSource = await conflict.getByText('notes/jvm.md').innerText()
  const draft = await description.inputValue()
  const blocked = await dialog.getByRole('button', { name: '保存证明' }).isDisabled()
  await conflict.getByRole('button', { name: '保留我的草稿' }).click()
  await dialog.getByRole('button', { name: '保存证明' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await trigger.click()
  const proof = page.getByRole('dialog', { name: '成果证明' })
  const saved = await proof.getByText('我的草稿', { exact: true }).innerText()
  expect(JSON.stringify({ original, originalSource, contents, currentSource, draft, blocked, saved }, null, 2) + '\n')
    .toMatchSnapshot('outcome-evidence-conflict.json')
})
