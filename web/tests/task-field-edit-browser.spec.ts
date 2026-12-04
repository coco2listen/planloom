import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect } from '@playwright/test'
import { once } from 'node:events'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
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

    const args = { taskId, estimatedMinutes: 60 }
    const edited = await client.callTool({ name: 'update_task', arguments: args })
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
    const estimate = page.locator('.task-detail-investment').getByText('1 小时', { exact: true })
    await estimate.waitFor()
    const current = await client.callTool({ name: 'get_task_detail', arguments: { taskId } })
    const history = await data('GET', '/history/TASK/' + taskId)
    expect(JSON.stringify({
      initial: (initial.structuredContent as TaskDetail).task.estimatedMinutes,
      web: { status: response.status(), payload: response.request().postDataJSON(), keyless: !response.request().headers()['idempotency-key'] },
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
    const independent = await client.callTool({ name: 'update_task', arguments: args })
    const latest = await client.callTool({ name: 'get_task_detail', arguments: { taskId } })
    const following = await data('GET', '/history/TASK/' + taskId)
    expect(JSON.stringify({
      newOperation: independent.structuredContent?.operationId === following.items[0].operationId
        && independent.structuredContent?.operationId !== history.items[0].operationId,
      status: independent.structuredContent?.outcome,
      independentTaskMinutes: (independent.structuredContent?.data as TaskView)?.estimatedMinutes,
      latest: (latest.structuredContent as TaskDetail).task.estimatedMinutes,
      history: following.items.slice(0, 3).map((entry: EstimateHistory) => [
        entry.channel, ...entry.changes.map(change => [change.oldValue?.integer, change.newValue?.integer]),
      ]),
    }, null, 2) + '\n').toMatchSnapshot('task-field-edit-mcp-independent.json')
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
      receivedRead()
      await holdRead
      await route.continue()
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

test('任务属性写入响应丢失或缺字段后读回事实，用户仍可授权独立保存', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '阅读规格', estimatedMinutes: 50 })
  const path = '/tasks/' + taskId
  const client = new Client({ name: 'planloom-write-recovery', version: '1.0.0' })
  try {
    await connect(client, service.home)
    const read = async () => {
      const result = await client.callTool({ name: 'get_task_detail', arguments: { taskId } })
      return (result.structuredContent as TaskDetail).task.estimatedMinutes
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(service.url + path)
    const editor = await openEditor(page)
    const field = editor.getByLabel('预计耗时（分钟）')
    const writes: { body: unknown; key: string | undefined }[] = []
    const save = (label = '保存') => editor.getByRole('button', { name: label, exact: true }).click()
    const recovery = editor.getByRole('status')
    const edit = page.getByRole('button', { name: '编辑任务属性', exact: true })
    let fault: 'matched' | 'changed' | 'dropped' | undefined = 'matched'
    await page.route('**/api' + path + '/details', async route => {
      const request = route.request()
      writes.push({ body: request.postDataJSON(), key: request.headers()['idempotency-key'] })
      if (fault === 'dropped') {
        await route.abort('failed')
        return
      }
      if (!fault) {
        await route.continue()
        return
      }
      const response = fault === 'changed' ? await route.fetch() : undefined
      if (response && !response.ok()) throw new Error(await response.text())
      const change = await client.callTool({
        name: 'update_task', arguments: { taskId, estimatedMinutes: fault === 'matched' ? 80 : 65 },
      })
      if (change.isError) throw new Error(JSON.stringify(change.structuredContent))
      if (response) {
        // 服务已真实提交，代理仅移除一项必备字段，保留成功包装与任务标识。
        const result = await response.json()
        delete result.data.allowedActions
        await route.fulfill({ response, json: result })
      } else {
        await route.abort('failed')
      }
    })

    await field.fill('80')
    await save()
    await recovery.getByText('当前字段已符合本次修改。仅凭当前值无法确认原请求。', { exact: true }).waitFor()
    const reached = { message: await recovery.innerText(), minutes: await read(), sends: writes.length }
    await editor.locator('footer').getByRole('button', { name: '关闭', exact: true }).click()

    fault = 'changed'
    await edit.click()
    await field.fill('70')
    await save()
    await recovery.getByText('最新任务中的预计耗时（分钟）为「65」。', { exact: true }).waitFor({ timeout: 8_000 })
    const other = { message: await recovery.innerText(), draft: await field.inputValue(), minutes: await read(), sends: writes.length }

    fault = 'dropped'
    await save('保存为新请求')
    const continued = editor.getByRole('button', { name: '保存为新请求', exact: true })
    await recovery.getByText('最新任务中的预计耗时（分钟）为「65」。', { exact: true }).waitFor()
    await continued.waitFor()
    const dropped = { draft: await field.inputValue(), minutes: await read(), sends: writes.length }
    const overflow = await page.locator('html').evaluate(element => element.scrollWidth - element.clientWidth)

    fault = undefined
    await continued.click()
    await editor.waitFor({ state: 'hidden' })
    const history = await data('GET', '/history/TASK/' + taskId)
    expect(JSON.stringify({
      reached, other, dropped, overflow,
      final: await read(),
      sends: writes.map(write => write.body),
      keyless: writes.every(write => write.key === undefined),
      history: history.items.slice(0, 4).map((entry: EstimateHistory) =>
        [entry.channel, entry.changes.find(change => change.field === 'ESTIMATED_MINUTES')?.newValue?.integer ?? null]),
    }, null, 2) + '\n').toMatchSnapshot('task-field-unknown-write.json')
  } finally {
    await client.close()
  }
})

test('stdio MCP 用业务读回区分四种写入结果，未知写入仅发一次', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '读取事务结果', estimatedMinutes: 40 })
  const path = '/tasks/' + taskId
  const requests: { method: string; key: boolean }[] = []
  let fault: 'lost' | 'malformed' | 'incomplete' | undefined
  let dropFirstPlanRead = false
  const proxy = createServer(async (request, response) => {
    try {
      const method = request.method!
      requests.push({ method, key: Boolean(request.headers['idempotency-key']) })
      const body = []
      for await (const chunk of request) body.push(chunk)
      const headers = new Headers()
      for (const name of ['authorization', 'content-type', 'idempotency-key']) {
        const value = request.headers[name]
        if (typeof value === 'string') headers.set(name, value)
      }
      const upstream = await fetch(service.url + request.url, {
        method,
        headers,
        body: method === 'GET' ? undefined : Buffer.concat(body),
      })
      const text = await upstream.text()
      if ((method === 'PATCH' && fault === 'lost') || (method === 'GET' && request.url?.includes('/plan-versions') && dropFirstPlanRead)) {
        dropFirstPlanRead = false
        request.socket.destroy()
        return
      }
      response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type')! })
      if (method === 'PATCH' && fault === 'incomplete') {
        const result = JSON.parse(text)
        delete result.data.allowedActions
        response.end(JSON.stringify(result))
      } else {
        response.end(method === 'PATCH' && fault === 'malformed' ? '{' : text)
      }
    } catch {
      response.destroy()
    }
  }).listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  const home = join(service.userHome, 'mcp-fault')
  await mkdir(home)
  await writeFile(join(home, 'config.json'), JSON.stringify({ port: (proxy.address() as AddressInfo).port }))
  const token = join(home, 'mcp-token')
  const serviceToken = await service.mcpToken()
  await writeFile(token, serviceToken, { mode: 0o600 })

  const client = new Client({ name: 'planloom-write-fault', version: '1.0.0' })
  try {
    await connect(client, home)
    const call = async (fields: Record<string, unknown>) => {
      const before = requests.length
      const result = await client.callTool({ name: 'update_task', arguments: { taskId, ...fields } })
      const { code, data, outcome, readBack, writeOutcome, causeCode } = result.structuredContent ?? {}
      return { error: result.isError ?? false, code, outcome, writeOutcome, causeCode, readBack: readBack ? {
        ...(readBack as { goalReached: boolean; version?: number }),
        fields: Object.fromEntries(Object.entries((readBack as { fields: Record<string, unknown> }).fields)
          .filter(([field]) => field !== 'history')),
        channels: (readBack as { fields: { history?: { items: { channel: string }[] } } }).fields.history?.items.slice(0, 2)
          .map(row => row.channel),
      } : undefined,
        value: (data as TaskView | undefined)?.estimatedMinutes, sent: requests.slice(before) }
    }
    const mcpApplied = await call({ estimatedMinutes: 45 })
    const rejected = await call({ activityTagId: '999999999' })
    await rename(token, token + '.paused')
    const notExecuted = await call({ estimatedMinutes: 50 })
    await rename(token + '.paused', token)
    await writeFile(token, 'invalid-token')
    const authentication = await call({ estimatedMinutes: 55 })
    await writeFile(token, serviceToken)

    fault = 'lost'
    const lost = await call({ estimatedMinutes: 80 })
    const webValueAfterLost = (await data('GET', path) as TaskDetail).task.estimatedMinutes
    fault = 'malformed'
    const malformed = await call({ estimatedMinutes: 90 })
    fault = 'incomplete'
    const incomplete = await call({ estimatedMinutes: 95 })
    fault = undefined

    const { database } = await service.readWorkspace()
    const holder = new DatabaseSync(database.path)
    let busy
    try {
      holder.exec('BEGIN IMMEDIATE')
      busy = await call({ estimatedMinutes: 60 })
    } finally {
      holder.close()
    }
    const webValueAfterBusy = (await data('GET', path) as TaskDetail).task.estimatedMinutes

    await call({ waitingFor: '等待供应商回复' })
    const beforeWaitClear = (await data('GET', path) as TaskDetail).task.waitingFor
    fault = 'lost'
    const lostWaitClear = await call({ waitingFor: null })
    const afterWaitClear = (await data('GET', path) as TaskDetail).task.waitingFor ?? null
    fault = undefined

    const beforeRead = requests.length
    dropFirstPlanRead = true
    const planHistory = await client.callTool({ name: 'list_plan_versions', arguments: { businessDate: '2026-11-20' } })
    const readOnly = { error: planHistory.isError ?? false, items: planHistory.structuredContent?.items,
      sent: requests.slice(beforeRead) }
    expect(JSON.stringify({
      mcpApplied, rejected, notExecuted, authentication, lost, webValueAfterLost, malformed, incomplete, busy, webValueAfterBusy,
      beforeWaitClear, lostWaitClear, afterWaitClear, readOnly,
    }, null, 2) + '\n').toMatchSnapshot('task-field-mcp-write-outcomes.json')
  } finally {
    await client.close()
    proxy.closeAllConnections()
    await new Promise<void>((resolve, reject) => proxy.close(error => error ? reject(error) : resolve()))
  }
})
