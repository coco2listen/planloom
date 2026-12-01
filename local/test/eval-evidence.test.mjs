import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, test, vi } from 'vitest'
import { installationReceipt, jsonLines } from '../evals/evidence.ts'
import { readWorldIds } from '../evals/world.ts'

async function message(op, directory) {
  try {
    return await op()
  } catch (error) {
    return error.message.replaceAll(directory, '<目录>')
  }
}

test('安装进程失败、无效回执及缓存映射损坏都能定位证据', async () => {
  const root = await mkdtemp(join(tmpdir(), 'planloom-evidence-'))
  try {
    const receipts = []
    for (const [status, stdout] of [[17, ''], [2, 'bad'], [0, 'bad'], [0, '{"items":[]}'],
      [0, '{"items":[],"status":{"clients":[],"recordedDirectory":{"path":"fixture"}}}']]) {
      const outcome = await message(() => installationReceipt({ status, stdout, stderr: '原日志' }, root), root)
      receipts.push([status, await readFile(join(root, 'install.json'), 'utf8'),
        await readFile(join(root, 'install.stderr'), 'utf8'), outcome])
    }
    const ids = []
    for (const rows of [[['一项', 42]], [[false, '1']], [['一项', '1'], ['二项', null]], [['一项', '1'], ['二项', '2']]]) {
      await writeFile(join(root, 'ids.json'), JSON.stringify(rows))
      const outcome = await message(() => readWorldIds(join(root, 'template.db')), root)
      ids.push(outcome instanceof Map ? [...outcome] : outcome)
    }
    expect({ receipts, ids }).toMatchInlineSnapshot(`
      {
        "ids": [
          "检查或重新生成种子缓存 <目录>/ids.json：证据结构不符，检查 0.1",
          "检查或重新生成种子缓存 <目录>/ids.json：证据结构不符，检查 0.0",
          "检查或重新生成种子缓存 <目录>/ids.json：证据结构不符，检查 1.1",
          [
            [
              "一项",
              "1",
            ],
            [
              "二项",
              "2",
            ],
          ],
        ],
        "receipts": [
          [
            17,
            "",
            "原日志",
            "安装入口退出 17，见 <目录>",
          ],
          [
            2,
            "bad",
            "原日志",
            "安装入口退出 2，见 <目录>",
          ],
          [
            0,
            "bad",
            "原日志",
            "安装回执 <目录>/install.json：无效 JSON",
          ],
          [
            0,
            "{"items":[]}",
            "原日志",
            "安装回执 <目录>/install.json：证据结构不符，检查 status",
          ],
          [
            0,
            "{"items":[],"status":{"clients":[],"recordedDirectory":{"path":"fixture"}}}",
            "原日志",
            {
              "items": [],
              "status": {
                "clients": [],
                "recordedDirectory": {
                  "path": "fixture",
                },
              },
            },
          ],
        ],
      }
    `)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('截断末行保留先前事件，首行、中间行及已结束的坏行报告位置', async () => {
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const observations = []
    const next = '{"type":"unfinished"}'
    for (const count of [1, 2, 4]) {
      const prefix = Array.from({ length: count }, (_, id) => JSON.stringify({ id })).join('\n')
      for (const cut of [1, 8, next.length - 1]) {
        warning.mockClear()
        const unfinished = prefix + '\n' + next.slice(0, cut)
        const lax = await message(() => jsonLines(unfinished, 'trace.jsonl', true), '<目录>')
        const strict = await message(() => jsonLines(unfinished, 'trace.jsonl', false), '<目录>')
        const terminated = await message(() => jsonLines(unfinished + '\n', 'trace.jsonl', true), '<目录>')
        observations.push([count, cut, Array.isArray(lax) ? lax.map(row => row.id).join(',') : lax,
          strict, terminated, ...warning.mock.calls.flat()])
      }
    }
    for (const raw of ['oops', '\noops', '{}\noops\n{}']) {
      observations.push([raw, await message(() => jsonLines(raw, 'trace.jsonl', true), '<目录>')])
    }
    expect(observations.map(row => JSON.stringify(row)).join('\n')).toMatchInlineSnapshot(`
      "[1,1,"0","trace.jsonl:2：无效 JSONL 记录","trace.jsonl:2：无效 JSONL 记录","trace.jsonl:2：末行不完整，保留前面的记录"]
      [1,8,"0","trace.jsonl:2：无效 JSONL 记录","trace.jsonl:2：无效 JSONL 记录","trace.jsonl:2：末行不完整，保留前面的记录"]
      [1,20,"0","trace.jsonl:2：无效 JSONL 记录","trace.jsonl:2：无效 JSONL 记录","trace.jsonl:2：末行不完整，保留前面的记录"]
      [2,1,"0,1","trace.jsonl:3：无效 JSONL 记录","trace.jsonl:3：无效 JSONL 记录","trace.jsonl:3：末行不完整，保留前面的记录"]
      [2,8,"0,1","trace.jsonl:3：无效 JSONL 记录","trace.jsonl:3：无效 JSONL 记录","trace.jsonl:3：末行不完整，保留前面的记录"]
      [2,20,"0,1","trace.jsonl:3：无效 JSONL 记录","trace.jsonl:3：无效 JSONL 记录","trace.jsonl:3：末行不完整，保留前面的记录"]
      [4,1,"0,1,2,3","trace.jsonl:5：无效 JSONL 记录","trace.jsonl:5：无效 JSONL 记录","trace.jsonl:5：末行不完整，保留前面的记录"]
      [4,8,"0,1,2,3","trace.jsonl:5：无效 JSONL 记录","trace.jsonl:5：无效 JSONL 记录","trace.jsonl:5：末行不完整，保留前面的记录"]
      [4,20,"0,1,2,3","trace.jsonl:5：无效 JSONL 记录","trace.jsonl:5：无效 JSONL 记录","trace.jsonl:5：末行不完整，保留前面的记录"]
      ["oops","trace.jsonl:1：无效 JSONL 记录"]
      ["\\noops","trace.jsonl:2：无效 JSONL 记录"]
      ["{}\\noops\\n{}","trace.jsonl:2：无效 JSONL 记录"]"
    `)
  } finally {
    warning.mockRestore()
  }
})

test('重评分分别校验两份持久化证据且独立于实时执行路径', async () => {
  const root = await mkdtemp(join(tmpdir(), 'planloom-evidence-'))
  const run = (args) => {
    const result = spawnSync(process.execPath, [
      fileURLToPath(new URL('../evals/goal-workflow.ts', import.meta.url)), ...args,
    ], { encoding: 'utf8', env: { ...process.env, PLANLOOM_EVAL_OUTPUT: root, PLANLOOM_TEST_JAR: 'relative' } })
    return [result.status, result.stderr.match(/^Error: (.*)$/mu)?.[1].replaceAll(root, '<目录>')]
  }
  try {
    const args = ['--score-evidence', 'create-rejected', root]
    const observations = join(root, 'observations.json')
    await writeFile(observations, 'null')
    const invalidObservations = run(args)
    await writeFile(observations, JSON.stringify({ prompts: ['目标'], skillLoad: { source: 'unverified' } }))
    await writeFile(join(root, 'tools-and-service.json'), '{broken')
    expect({ invalidObservations, invalidProjection: run(args), live: run(['create-rejected']) }).toMatchInlineSnapshot(`
      {
        "invalidObservations": [
          1,
          "补齐重评分材料 <目录>/observations.json：证据结构不符，检查 <根>",
        ],
        "invalidProjection": [
          1,
          "补齐重评分材料 <目录>/tools-and-service.json：无效 JSON",
        ],
        "live": [
          1,
          "PLANLOOM_TEST_JAR 必须指向绝对路径",
        ],
      }
    `)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('目标工作流将捕获材料损坏和服务端业务拒绝分别投影', async () => {
  let capture
  vi.doMock('../evals/mcp-response-fixture.ts', () => ({
    interceptMcpResponses: async (_service, transform) => { capture = transform },
  }))
  try {
    const { default: rejected } = await import('../evals/scenarios/goal-workflow/create-rejected.ts')
    const { goalWriteRecovery } = await import('../evals/goal-write-recovery.ts')
    const service = { data: async () => ({ items: [], taskId: '42', version: 0 }) }
    const trace = { calls: [], events: [] }
    const request = { method: 'POST', pathname: '/api/goals', status: 422, payload: { code: 'REFERENCE_INVALID' } }
    await rejected.prepare(service)
    capture({ ...request, requestBody: '{' })
    const { upstream } = await rejected.observe({ service, traces: [trace] })
    const recovery = goalWriteRecovery('reuse', {})
    await recovery.prepare(service)
    for (const body of ['{"name":"A","tasks":[{"name":"B"}]}', '{"name":"C"}', '{"name":"A","tasks":[false]}']) {
      capture({ ...request, requestBody: body })
    }
    const { attempts } = await recovery.observe({ service, traces: [trace] })
    expect({ upstream, plans: attempts.map(({ samePlanAsFirst, submissionError }) =>
      [samePlanAsFirst, submissionError ?? null]) }).toMatchInlineSnapshot(`
        {
          "plans": [
            [
              true,
              null,
            ],
            [
              false,
              null,
            ],
            [
              null,
              "提交 3：提交方案：证据结构不符，检查 tasks.0",
            ],
          ],
          "upstream": {
            "fixtureError": "create-rejected：解析创建请求：无效 JSON",
          },
        }
      `)
  } finally {
    vi.doUnmock('../evals/mcp-response-fixture.ts')
  }
})

test('协调投影保留坏参数前后的事件并标出会话内的位置', async () => {
  const { researchCoordination } = await import('../evals/goal-workflow.ts')
  const root = await mkdtemp(join(tmpdir(), 'planloom-coordination-'))
  try {
    const sessions = join(root, 'sessions')
    await mkdir(sessions)
    const events = [
      { name: 'spawn_agent', arguments: '{"task_name":"research"}' },
      { name: 'spawn_agent', arguments: '{bad' },
      { name: 'wait_agent' },
    ].map(call => JSON.stringify({ type: 'response_item', payload: { type: 'function_call', ...call } }))
    await writeFile(join(sessions, 'rollout-test-parent.jsonl'), events.join('\n'))
    expect(await researchCoordination(root, 'parent')).toMatchInlineSnapshot(`
      [
        {
          "action": "spawn_agent",
          "agent": "research",
          "timestamp": undefined,
        },
        {
          "action": "unverified",
          "agent": undefined,
          "event": 2,
          "file": "rollout-test-parent.jsonl",
          "timestamp": undefined,
        },
        {
          "action": "wait",
          "agent": undefined,
          "timestamp": undefined,
        },
      ]
    `)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
