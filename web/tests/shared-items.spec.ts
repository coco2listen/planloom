import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcp, withGoalMcpClient } from './goal-detail-fixture'
import { test } from './isolated-server'

test('共用条目保留真实的处理任务', async ({ page, service }, info) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const { goalId } = (await createGoal({ name: '准备技术面试' })).goal.goal
  const introductory = await createTask({ name: '练习持久化', attributions: [{ goalId }],
    materials: 'https://example.org/reference' })
  const interview = await createTask({ name: '练习持久化', attributions: [{ goalId }] })
  const unrelated = await createTask({ name: '独立阅读', attributions: [{ goalId }] })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/tasks/' + introductory)
  await page.getByText('资料与执行步骤', { exact: true }).click()
  const reference = await page.getByText('https://example.org/reference', { exact: true }).textContent()
  await page.getByRole('button', { name: '新建集合', exact: true }).click()
  await page.getByLabel('集合名称', { exact: true }).fill('技术面试题单')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByRole('button', { name: '新增条目', exact: true }).click()
  await page.getByLabel('条目名称', { exact: true }).fill('第 7 题')
  await page.getByLabel('条目内容', { exact: true }).fill('解释持久化方试。')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByText('解释持久化方试。', { exact: true }).waitFor()

  const collection = await withGoalMcp(service.home, async call => {
    const listed = await call('list_item_collections', { taskId: introductory })
    const { collectionId } = listed.items[0]
    const shared = await call('get_item_collection', { collectionId })
    const { itemId } = shared.items[0]
    await call('link_task_item_collection', { taskId: interview, collectionId })
    await call('update_collection_item', { collectionId, itemId, title: '第 7 题', content: '解释持久化方式。' })
    await call('record_item_processing', { collectionId, itemId, taskId: introductory,
      businessDate: '2026-11-19', result: '完成初学练习' })
    const generic = await call('create_collection_item', { collectionId, title: '整改项：补齐边界案例' })
    return { collectionId: collectionId as string, itemId: itemId as string, other: generic.data.title }
  })

  const rejected = await page.request.post(service.url +
    '/api/item-collections/' + collection.collectionId + '/items/' + collection.itemId + '/processing-records', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken() },
    data: { taskId: unrelated, businessDate: '2026-11-19' },
  })
  const rejection = await rejected.json()

  await page.goto(service.url + '/tasks/' + interview)
  await page.getByText('解释持久化方式。', { exact: true }).waitFor()
  await page.getByRole('button', { name: '第 7 题的处理记录', exact: true }).click()
  const history = page.getByRole('region', { name: '第 7 题的处理记录' })
  await history.getByText('本任务处理 0 次', { exact: true }).waitFor()
  await history.getByText('完成初学练习', { exact: true }).waitFor()
  const taskIdLabels = { [introductory]: '<初学任务>', [interview]: '<模拟面试任务>' }
  const projectHistory = async () => [await history.getByText(/^本任务处理/).textContent(),
    (await history.locator('li').allTextContents()).map(text =>
      text.replaceAll(introductory, taskIdLabels[introductory]).replaceAll(interview, taskIdLabels[interview])),
    await history.getByRole('link', { name: '练习持久化', exact: true }).evaluateAll((links, labels) =>
      links.map(link => [labels[link.getAttribute('href')?.split('/').at(-1) ?? ''] ?? '<其他>',
        getComputedStyle(link).textDecorationLine]), taskIdLabels)]
  const before = await projectHistory()
  await page.getByRole('button', { name: '记录本次处理', exact: true }).click()
  await page.getByLabel('处理日期', { exact: true }).fill('2026-11-19')
  await page.getByLabel('处理结果', { exact: true }).fill('模拟面试时再次解释')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await history.getByText('本任务处理 1 次', { exact: true }).waitFor()
  await history.getByText('模拟面试时再次解释', { exact: true }).waitFor()
  const after = await projectHistory()
  await page.screenshot({ path: info.outputPath('shared-items-390.png'), fullPage: true })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

  await history.getByRole('link', { name: '练习持久化', exact: true }).and(history.locator(`a[href="/tasks/${introductory}"]`)).click()
  await page.waitForURL(service.url + '/tasks/' + introductory)
  const corrected = await page.getByText('解释持久化方式。', { exact: true }).textContent()
  const deletion = await data('POST', '/tasks/' + introductory + '/deletion-preview')
  await page.goto(service.url + '/tasks/' + unrelated)
  await page.getByRole('button', { name: '关联已有集合', exact: true }).click()
  await page.getByLabel('已有集合', { exact: true }).selectOption({ label: '技术面试题单' })
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByText('解释持久化方式。', { exact: true }).waitFor()
  const linked = await withGoalMcp(service.home, async call => {
    await call('link_task_item_collection', { taskId: unrelated, collectionId: collection.collectionId })
    return (await call('list_item_collections', { taskId: unrelated })).total
  })
  const unrelatedPreview = await data('POST', '/tasks/' + unrelated + '/deletion-preview')
  await data('DELETE', '/tasks/' + unrelated + '?' + new URLSearchParams({
    baseVersion: '0', previewBasis: unrelatedPreview.previewBasis,
  }))
  const mcp = await withGoalMcp(service.home, async call => {
    const keys = { collectionId: collection.collectionId, itemId: collection.itemId }
    const all = await call('list_item_processing_records', keys)
    const inTask = await call('list_item_processing_records', { ...keys, taskId: interview })
    return {
      all: all.items.map(({ taskId, taskName, businessDate, result }: {
        taskId: string; taskName: string; businessDate: string; result: string;
      }) => [taskIdLabels[taskId], taskName, businessDate, result]),
      inTask: inTask.total,
    }
  })

  expect(JSON.stringify({ reference, corrected, generic: collection.other,
    rejection: [rejected.status(), rejection.code], before, after,
    deletion: [deletion.deletable, deletion.blockers.map(({ kind }: { kind: string }) => kind)],
    linkWithoutHistory: [linked, unrelatedPreview.deletable], mcp, overflow,
  }, null, 2) + '\n').toMatchSnapshot('shared-items.json')
})

test.describe('既有任务升级', () => {
  test.use({ initialJar: process.env.PLANLOOM_TEST_PRE_ITEM_COLLECTIONS_JAR })

  test('已有资料与任务归属可续用，并从空集合开始', async ({ page, service }) => {
    const { createGoal, createTask, data } = await goalTestSession(page, service)
    const { goalId } = (await createGoal({ name: '核对工程设置' })).goal.goal
    const taskId = await createTask({ name: '检查配置', attributions: [{ goalId }],
      materials: 'https://example.org/config' })
    const taskReadBack = async () => {
      const { task, attributions } = await data('GET', '/tasks/' + taskId)
      return [task.name, task.materials, attributions.map(({ goal }: { goal: { name: string } }) => goal.name)]
    }
    const before = await taskReadBack()
    await service.restartInitialized()
    const after = await taskReadBack()
    await page.goto(service.url + '/tasks/' + taskId)
    const empty = await page.getByText('尚未关联条目集合', { exact: true }).textContent()
    const current = await withGoalMcp(service.home, async call => {
      const lookup = await call('list_item_collections', { taskId })
      const created = await call('create_item_collection', { taskId, name: '待确认设定' })
      const add = await call('create_collection_item', { collectionId: created.data.collectionId,
        title: '确认超时设定', content: '临时建议：30 秒。' })
      const changed = await call('update_collection_item', { collectionId: created.data.collectionId,
        itemId: add.data.itemId, content: null })
      return [lookup.total, created.data.name, changed.data.title, changed.data.content]
    })
    await page.reload()
    const fixtureName = await page.getByRole('heading', { name: '确认超时设定', exact: true }).textContent()
    expect(JSON.stringify({ before, after, empty, current, fixtureName }, null, 2) + '\n')
      .toMatchSnapshot('shared-items-upgrade.json')
  })
})

test('处理记录的响应丢失后先读回原任务的历史', async ({ page, service }) => {
  const { createGoal, createTask } = await goalTestSession(page, service)
  const { goalId } = (await createGoal({ name: '整改验收' })).goal.goal
  const taskId = await createTask({ name: '整改日期校验', attributions: [{ goalId }] })
  const { collectionId, itemId } = await withGoalMcp(service.home, async call => {
    const created = (await call('create_item_collection', { taskId, name: '交付检查项' })).data
    const item = (await call('create_collection_item', { collectionId: created.collectionId,
      title: '重新核对日期' })).data
    return { collectionId: created.collectionId, itemId: item.itemId }
  })
  const recordPath = `/api/item-collections/${collectionId}/items/${itemId}/processing-records`
  const writes: number[] = []
  await page.route(service.url + recordPath, async route => {
    if (route.request().method() !== 'POST') return route.continue()
    const forwarded = await route.fetch()
    writes.push(forwarded.status())
    await route.abort()
  })
  await page.goto(service.url + '/tasks/' + taskId)
  await page.getByRole('button', { name: '重新核对日期的处理记录', exact: true }).click()
  await page.getByRole('button', { name: '记录本次处理', exact: true }).click()
  await page.getByLabel('处理日期', { exact: true }).fill('2026-11-19')
  await page.getByLabel('处理结果', { exact: true }).fill('验证日期已写入')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  const read = page.getByRole('button', { name: '读取当前结果', exact: true })
  const resubmit = page.getByRole('button', { name: '确认再次提交', exact: true })
  await read.waitFor()
  const before = await resubmit.isDisabled()
  await read.click()
  const observation = await page.getByText(/^本任务现有 1 次处理记录/).textContent()
  const kept = await page.getByLabel('处理结果', { exact: true }).inputValue()
  await page.getByRole('button', { name: '取消', exact: true }).click()
  const record = await page.getByText('验证日期已写入', { exact: true }).textContent()
  expect(JSON.stringify({ before, observation, kept, record, writes }, null, 2) + '\n')
    .toMatchSnapshot('shared-items-unverified.json')
})

test('stdio MCP 追加写入丢失回执后按作用域读回，停止自动重发', async ({ page, service }) => {
  const { createTask } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '处理来源' })
  const otherTask = await createTask({ name: '另一来源' })
  const name = '核对范围'
  const title = '核对条目'
  const input = { taskId, businessDate: '2026-11-19', result: '已核对' }
  const { collectionId, itemId } = await withGoalMcp(service.home, async call => {
    await call('create_item_collection', { taskId: otherTask, name })
    const { collectionId } = (await call('create_item_collection', { taskId, name })).data
    const { itemId } = (await call('create_collection_item', { collectionId, title })).data
    await call('link_task_item_collection', { taskId: otherTask, collectionId })
    await call('record_item_processing', { collectionId, itemId, ...input, taskId: otherTask })
    await call('record_item_processing', { collectionId, itemId, ...input })
    return { collectionId, itemId }
  })

  const requests: [string | undefined, string | undefined, number][] = []
  const proxy = createServer(async (request, response) => {
    try {
      const body = []
      for await (const chunk of request) body.push(chunk)
      const method = request.method
      const upstream = await fetch(service.url + request.url, {
        method,
        headers: {
          Authorization: request.headers.authorization!,
          'Content-Type': 'application/json',
        },
        body: method === 'POST' ? Buffer.concat(body) : undefined,
      })
      const text = await upstream.text()
      requests.push([method, request.url, upstream.status])
      if (method === 'POST') {
        request.socket.destroy()
        return
      }
      response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type')! })
      response.end(text)
    } catch {
      response.destroy()
    }
  }).listen(0, '127.0.0.1')

  try {
    await once(proxy, 'listening')
    const home = join(service.userHome, 'item-collection-mcp-fault')
    await mkdir(home)
    await writeFile(join(home, 'config.json'), JSON.stringify({ port: (proxy.address() as AddressInfo).port }))
    await writeFile(join(home, 'mcp-token'), await service.mcpToken(), { mode: 0o600 })
    const labels = { [taskId]: '<来源任务>', [collectionId]: '<集合>', [itemId]: '<条目>' }
    let candidateId = 0
    const ids = new Map<string, string>(Object.entries(labels))
    const normalize = (value: string) => value.replace(/[1-9][0-9]{15,}/g, id => {
      if (!ids.has(id)) ids.set(id, `<候选 ${++candidateId}>`)
      return ids.get(id)!
    })
    const result = await withGoalMcpClient(home, async client => {
      const operations = [
        ['create_item_collection', { taskId, name }],
        ['create_collection_item', { collectionId, title }],
        ['record_item_processing', { collectionId, itemId, ...input }],
      ] as const
      const outcomes = []
      for (const [name, args] of operations) {
        const result = await client.callTool({ name, arguments: args })
        const { code, causeCode, readBack, outcome } = result.structuredContent ?? {}
        outcomes.push({ name, isError: result.isError, code, causeCode, readBack, outcome })
      }
      return outcomes
    })
    expect(normalize(JSON.stringify({ result, requests }, null, 2)) + '\n')
      .toMatchSnapshot('shared-items-mcp-unverified.json')
  } finally {
    await new Promise<void>((resolve, reject) => proxy.close(error => error ? reject(error) : resolve()))
  }
})

test('同一时刻的处理记录完整翻页，游标绑定来源筛选', async ({ page, service }) => {
  const { createTask, mcp, data, request } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '复查批量处理记录' })
  const collection = await data('POST', '/item-collections', { taskId, name: '检查项' }, mcp)
  const path = '/item-collections/' + collection.collectionId + '/items'
  const item = await data('POST', path, { title: '复查指标' }, mcp)
  const records = path + '/' + item.itemId + '/processing-records'
  for (let index = 1; index <= 51; index++) {
    await data('POST', records, { taskId, businessDate: '2026-11-19', result: String(index) }, mcp)
  }
  const first = await data('GET', records, undefined, mcp)
  const cursor = new URLSearchParams({ before: first.nextCursor })
  const second = await data('GET', records + '?' + cursor, undefined, mcp)
  const wrongScope = await request('GET', records + '?' + new URLSearchParams({ before: first.nextCursor, taskId }),
    undefined, mcp)
  const digest = (history: { items: { result: string }[]; total: number; nextCursor: string | null }) => ({
    total: history.total, results: history.items.map(row => Number(row.result)), more: history.nextCursor !== null,
  })
  expect(JSON.stringify({ first: digest(first), second: digest(second),
    wrongScope: [wrongScope.status, wrongScope.body.code] }, null, 2) + '\n')
    .toMatchSnapshot('shared-items-pagination.json')
})

test('共用集合与条目公开创建、关联、修订和处理事实的渠道', async ({ page, service }) => {
  const { createTask, data, request, web } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '初学任务' })
  const otherTask = await createTask({ name: '复习任务' })
  const stale = await request('POST', '/item-collections', { taskId, name: '旧规划空间' },
    { ...web, 'X-Planloom-Service-Pid': String(service.pid + 1) }, '')
  const { collectionId } = await data('POST', '/item-collections', { taskId, name: '共用练习' })
  const path = '/item-collections/' + collectionId + '/items'
  const { itemId } = await data('POST', path, { title: '写入事务', content: '初稿' })
  const project = (history: { items: { operationType: string; channel: string; changes: {
    field: string; oldValue?: { text?: string }; newValue?: { text?: string; reference?: { id: string; name: string } }
  }[] }[] }, processingId: string) =>
    history.items.map(({ operationType, channel, changes }) => [operationType, channel, changes.map(row => [
      row.field, row.oldValue?.text ?? null,
      row.newValue?.text === processingId ? '<实际处理记录>' : row.newValue?.text ?? row.newValue?.reference?.name ?? null,
    ])])
  await service.setClock('2026-11-19T04:01:00Z')
  await withGoalMcp(service.home, async call => {
    await call('link_task_item_collection', { taskId: otherTask, collectionId })
    await call('link_task_item_collection', { taskId: otherTask, collectionId })
    const revised = await call('update_collection_item', { collectionId, itemId, content: null })
    await call('update_collection_item', { collectionId, itemId, content: null })
    const fact = await call('record_item_processing', { collectionId, itemId, taskId: otherTask,
      businessDate: '2026-11-19', result: '复习时解释清楚' })
    const collection = await call('list_entity_history', { entityType: 'ITEM_COLLECTION', entityId: collectionId })
    const item = await data('GET', '/history/COLLECTION_ITEM/' + itemId)
    const history = await call('list_item_processing_records', { collectionId, itemId, taskId: otherTask })
    expect(JSON.stringify({
      staleProcess: [stale.status, stale.body.code],
      taskCollections: (await call('list_item_collections', { taskId })).items.map((row: { name: string }) => row.name),
      collection: project(collection as unknown as Parameters<typeof project>[0], fact.data.recordId), item: project(item, fact.data.recordId),
      version: revised.data.version, facts: history.items.map((row: { recordId: string; result: string }) =>
        [row.recordId === fact.data.recordId, row.result]),
    }, null, 2) + '\n').toMatchSnapshot('shared-items-write-evidence.json')
  })
})
