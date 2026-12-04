import { expect } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'
import { readFile } from 'node:fs/promises'
import { variantEvidence } from './visual-evidence'

const viewports = [390, 639, 640, 641, 1280].map(width => ({ width, height: 800 }))
// 基准包含待审核提议及生效目录，使用本测试相同的流程数据和视口。
const contentPixelLimit = 7_000

test.use({ initialClock: '2026-10-20T11:10:00Z' })

test('规则区使用定稿页面比较桌面、窄屏和断点', async ({ page, service }, info) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const send = async (method: string, path: string, data?: object, headers: Record<string, string> = mcp) => {
    const response = await page.request.fetch(service.url + '/api' + path, { method,
      headers, data,
    })
    if (!response.ok()) throw new Error(method + ' ' + path + ' ' + await response.text())
    return (await response.json()).data
  }
  const at = (time: string) => service.setClock(new Date('2026-' + time + '+08:00').toISOString())
  const java = (await send('POST', '/goals', { name: 'Java 后端' })).goal.goal.goalId as string
  const database = (await send('POST', '/goals', { name: '数据库专项' })).goal.goal.goalId as string
  const confirm = ( changeId: string) =>
    send('POST', '/pending-changes/' + changeId + '/confirm', undefined, web)
  const create = ( body: string, goalIds: string[], dateFrom: string | null = null, dateTo = dateFrom) =>
    send('POST', '/rules', { body, goalIds, dateFrom, dateTo })
  const long = async ( body: string, goalIds: string[]) => {
    const proposal = await create( body, goalIds)
    return (await confirm( proposal.pendingChange.pendingChangeId)).target.id as string
  }
  const changeScope = (id: string, baseVersion: number, goalIds: string[],
    dateFrom: string | null, dateTo: string | null, aiNote?: string) =>
    send('PUT', '/rules/' + id + '/scope', { baseVersion, goalIds, dateFrom, dateTo, aiNote })
  const temporaryToEdit = async ( body: string, goalIds: string[], from: string, to: string) => {
    const created = await create( body + '待确认', goalIds, from, to)
    await send('PATCH', '/rules/' + created.rule.ruleId, { baseVersion: 0, body }, web)
  }
  const disabled = async ( body: string) => {
    const id = await long( body, [database])
    const uri = '/rules/' + id + '/disable'
    const preview = await send('POST', uri + '/preview', { baseVersion: 0 }, web)
    await send('POST', uri, { baseVersion: 0, previewBasis: preview.previewBasis }, web)
  }

  await at('10-20T19:10:00')
  await long( '周日不安排工作与项目实践。', [])
  await at('10-28T08:40:00')
  const night = await long( '晚间安排任务类计划项。', [])
  await send('PATCH', '/rules/' + night, { baseVersion: 0, body: '晚上 22:30 之后不安排任务类计划项。' }, web)
  await at('11-02T10:20:00')
  await disabled( '每天先完成数据库练习，再学习 Spring。')
  await disabled( 'DevOps 目标每周至少安排 2 次实践。')
  await at('11-03T21:30:00')
  await long( 'Java 学习优先项目实践，理论学习排在项目实践之后。', [java])
  await at('11-09T08:30:00')
  await temporaryToEdit( '本周先用课程项目复习，暂停算法新题。', [java], '2026-11-09', '2026-11-15')
  await at('11-10T09:12:00')
  await long( '每天至少安排 2 小时学习，除非当日有已确认的休息安排。', [])
  await at('11-14T20:05:00')
  await temporaryToEdit( '数据库专项在本周不安排新任务，只复习已完成内容。',
    [database], '2026-11-16', '2026-11-22')
  await at('11-15T21:40:00')
  const first = await long( '只安排半天学习，优先保证项目实践。', [java])
  const dated = await changeScope(first, 0, [java], '2026-11-17', '2026-11-17')
  await confirm( dated.pendingChange.pendingChangeId)
  await changeScope(first, 1, [java], null, null,
    '你上次说「以后都按这个来」；提议移除日期区间，使其成为长期规则。')
  await at('11-16T22:00:00')

  await page.goto(service.url + '/rules')
  await page.getByRole('button', { name: '周日不安排工作与项目实践。', exact: true }).waitFor()
  await page.getByText('只安排半天学习，优先保证项目实践。', { exact: false }).first().waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const measurements = []
  const formal = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    measurements.push({ width: viewport.width, overflow })
    if (viewport.width === 390 || viewport.width === 1280) {
      const screenshot = await page.screenshot({ animations: 'disabled', path: info.outputPath('rules-page-' + viewport.width + '.png') })
      const reference = await readFile(new URL('./expected/rules-release-' + viewport.width + '.png', import.meta.url))
      const report = await variantEvidence(info, 'rules-' + viewport.width, screenshot, reference, { top: 56 })
      formal.push({ width: viewport.width, withinTolerance: report.differingPixels <= contentPixelLimit })
    }
  }
  expect.soft(JSON.stringify(measurements, null, 2)).toMatchSnapshot('rules-overflow.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2)).toMatchSnapshot('rules-formal.json')
  }
})
