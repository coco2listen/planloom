import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'
import type { Page } from '@playwright/test'
import type { TaskDetail, TaskView } from '../src/features/task/types/task'

test('Web 与 stdio MCP 显式修改同一任务字段并记录两个来源', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '阅读规格', estimatedMinutes: 50 })
  const path = '/tasks/' + taskId
  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' })
  try {
    await connect(client, service.home)
    const initial = await client.callTool({ name: 'get_task_detail', arguments: { taskId } })
    await page.goto(service.url + path)
    const dialog = await openEditor(page)
    await dialog.getByLabel('预计耗时（分钟）').fill('80')
    const sent = page.waitForResponse(response => response.url().endsWith(path + '/details')
      && response.request().method() === 'PATCH')
    await dialog.getByRole('button', { name: '保存', exact: true }).click()
    const response = await sent
    await dialog.waitFor({ state: 'hidden' })

    const args = { taskId, requestId: 'f7429c02-bcf0-4e74-8eb9-d0d87b97ee51', estimatedMinutes: 60 }
    const edited = await client.callTool({ name: 'update_task', arguments: args })
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
    const estimate = page.locator('.task-detail-investment').getByText('1 小时', { exact: true })
    await estimate.waitFor()
    const current = await client.callTool({ name: 'get_task_detail', arguments: { taskId } })
    const history = await data('GET', '/history/TASK/' + taskId)
    expect(JSON.stringify({
      initial: (initial.structuredContent as TaskDetail).task.estimatedMinutes,
      web: { status: response.status(), payload: response.request().postDataJSON() },
      mcp: { outcome: edited.structuredContent?.outcome, minutes: (edited.structuredContent?.data as TaskView)?.estimatedMinutes },
      readBack: (current.structuredContent as TaskDetail).task.estimatedMinutes,
      webReadBack: await estimate.innerText(),
      history: history.items.slice(0, 2).map((entry: EstimateHistory) => [
        entry.channel, ...entry.changes.map(change => [change.field, change.oldValue?.integer, change.newValue?.integer]),
      ]),
    }, null, 2) + '\n').toMatchSnapshot('task-field-edit-channels.json')

    const afterAgent = await openEditor(page, false)
    await afterAgent.getByLabel('预计耗时（分钟）').fill('80')
    await afterAgent.getByRole('button', { name: '保存', exact: true }).click()
    await afterAgent.waitFor({ state: 'hidden' })
    const replay = await client.callTool({ name: 'update_task', arguments: args })
    const latest = await client.callTool({ name: 'get_task_detail', arguments: { taskId } })
    const following = await data('GET', '/history/TASK/' + taskId)
    expect(JSON.stringify({
      receipt: replay.structuredContent?.operationId === history.items[0].operationId,
      status: replay.structuredContent?.outcome,
      replayTaskMinutes: (replay.structuredContent?.data as TaskView)?.estimatedMinutes,
      latest: (latest.structuredContent as TaskDetail).task.estimatedMinutes,
      history: following.items.slice(0, 3).map((entry: EstimateHistory) => [
        entry.channel, ...entry.changes.map(change => [change.oldValue?.integer, change.newValue?.integer]),
      ]),
    }, null, 2) + '\n').toMatchSnapshot('task-field-edit-mcp-replay.json')
  } finally {
    await client.close()
  }
})

type EstimateHistory = {
  channel: string
  changes: { field: string; oldValue: { integer: number }; newValue: { integer: number } }[]
}

async function connect(client: Client, home: string) {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
    env: { PLANLOOM_HOME: home },
  }))
}

async function openEditor(page: Page, expand = true) {
  if (expand) await page.getByLabel('更多任务信息', { exact: true }).click()
  await page.getByRole('button', { name: '编辑任务属性', exact: true }).click()
  return page.getByRole('dialog', { name: '编辑任务属性' })
}

test('实时读回更新未编辑字段并保留输入，只保存本次编辑', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '阅读规格', estimatedMinutes: 50 })
  const otherId = await createTask({ name: '其他任务', estimatedMinutes: 20 })
  const path = '/tasks/' + taskId
  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' })
  try {
    await connect(client, service.home)
    const write = (fields: Record<string, unknown>) => client.callTool({
      name: 'update_task', arguments: { taskId, ...fields },
    })
    await write({ description: '打开页面前写入' })
    await page.clock.install()
    await page.goto(service.url + path)
    const editor = await openEditor(page)
    const name = editor.getByLabel('名称', { exact: true })
    const minutes = editor.getByLabel('预计耗时（分钟）')
    const minutesId = await minutes.getAttribute('id')
    const onOpen = await editor.getByLabel('说明', { exact: true }).inputValue()
    await name.fill('已核对的规格')

    // 延迟一次真实读回，验证响应到达前后的输入值。
    let releaseRead!: () => void
    const holdRead = new Promise<void>(resolve => { releaseRead = resolve })
    let receivedRead!: () => void
    const startedRead = new Promise<void>(resolve => { receivedRead = resolve })
    await page.route('**/api' + path, async route => {
      const response = await route.fetch()
      receivedRead()
      await holdRead
      await route.fulfill({ response })
    }, { times: 1 })
    await write({ estimatedMinutes: 60 })
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
    await startedRead
    const inFlight = await Promise.all([name.inputValue(), minutes.inputValue()])
    releaseRead()
    await page.waitForFunction(id => (document.getElementById(id) as HTMLInputElement)?.value === '60', minutesId!)
    const afterFocus = await Promise.all([name.inputValue(), minutes.inputValue()])

    await write({ estimatedMinutes: 70 })
    await write({ taskId: otherId, estimatedMinutes: 40 })
    await page.clock.fastForward(60_001)
    await page.waitForFunction(id => (document.getElementById(id) as HTMLInputElement)?.value === '70', minutesId!)
    const afterPoll = await Promise.all([name.inputValue(), minutes.inputValue()])

    const sent = page.waitForResponse(response => response.url().endsWith(path + '/details')
      && response.request().method() === 'PATCH')
    await editor.getByRole('button', { name: '保存', exact: true }).click()
    const saved = await sent
    await editor.waitFor({ state: 'hidden' })
    const heading = page.getByRole('heading', { name: '已核对的规格', level: 1, exact: true })
    await heading.waitFor()
    const read = async (id: string) => {
      const result = await client.callTool({ name: 'get_task_detail', arguments: { taskId: id } })
      const { name, estimatedMinutes, description } = (result.structuredContent as TaskDetail).task
      return [name, estimatedMinutes, description]
    }
    const afterSave = await read(taskId)
    const other = await read(otherId)

    const cleared = await write({ estimatedMinutes: null })
    const afterClear = await read(taskId)
    const current: TaskDetail = await data('GET', path)
    expect(JSON.stringify({
      onOpen, inFlight, afterFocus, afterPoll,
      webSave: { status: saved.status(), data: saved.request().postDataJSON(), heading: await heading.innerText() },
      afterSave, other,
      clear: { outcome: cleared.structuredContent?.outcome, afterClear, webMinutes: current.task.estimatedMinutes },
    }, null, 2) + '\n').toMatchSnapshot('task-field-edit-refresh.json')
  } finally {
    await client.close()
  }
})
