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
    const receipt = (status, stdout) => message(() => installationReceipt({ status, stdout, stderr: '原日志' }, root), root)
    await writeFile(join(root, 'ids.json'), '[["一项",42]]')
    expect({
      exit: await receipt(17, ''), syntax: await receipt(0, 'bad'), schema: await receipt(0, '{"items":[]}'),
      stdout: await readFile(join(root, 'install.json'), 'utf8'), stderr: await readFile(join(root, 'install.stderr'), 'utf8'),
      ids: await message(() => readWorldIds(join(root, 'template.db')), root),
    }).toMatchInlineSnapshot(`
      {
        "exit": "安装入口退出 17，见 <目录>",
        "ids": "检查或重新生成种子缓存 <目录>/ids.json：证据结构不符，检查 0.1",
        "schema": "安装回执 <目录>/install.json：证据结构不符，检查 status",
        "stderr": "原日志",
        "stdout": "{"items":[]}",
        "syntax": "安装回执 <目录>/install.json：无效 JSON",
      }
    `)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('截断末行保留先前事件，首行、中间行及已结束的坏行报告位置', async () => {
  const cases = ['{"type":"done"}\n{"type"', 'oops', '\noops', '{}\noops\n{}', '{}\noops\n']
  expect(await Promise.all(cases.map(raw => message(() => jsonLines(raw, 'trace.jsonl', true), '<目录>')))).toMatchInlineSnapshot(`
    [
      [
        {
          "type": "done",
        },
      ],
      "trace.jsonl:1：无效 JSONL 记录",
      "trace.jsonl:2：无效 JSONL 记录",
      "trace.jsonl:2：无效 JSONL 记录",
      "trace.jsonl:2：无效 JSONL 记录",
    ]
  `)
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
