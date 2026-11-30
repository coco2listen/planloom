import { parseEvidence } from './evidence.ts'
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'
import { anchorTime, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'
import { historyDaySchema, writeHistory } from './seed-history.ts'

const stepSchema = z.strictObject({
  at: z.iso.datetime().optional(),
  path: z.string(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).default('GET'),
  channel: z.enum(['WEB', 'MCP']).default('WEB'),
  body: z.unknown().optional(),
  save: z.string().optional(),
  ids: z.record(z.string(), z.string()).optional(),
})
const worldSchema = z.strictObject({
  schemaVersion: z.literal('1'),
  steps: z.array(stepSchema),
  history: z.strictObject({
    days: z.array(historyDaySchema),
    taskId: z.string(),
    activityTagId: z.string(),
  }).optional(),
  afterHistory: z.array(stepSchema).default([]),
  observe: z.record(z.string(), z.string()),
  project: z.record(z.string(), z.string()),
  // 初始化默认对象在没有写入结果时从读取列表获得稳定标识。
  stableEntityIds: z.array(z.strictObject({ collection: z.string(), id: z.string(), identity: z.string() })).default([]),
})
type Step = z.output<typeof stepSchema>
type World = z.output<typeof worldSchema>
type State = { results: Map<string, unknown>; ids: Map<string, string> }
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n'

function locate(source: unknown, pointer: string): unknown {
  const value = pointer.split('/').slice(1).reduce<unknown>((node, rawKey) => {
    const key = rawKey.replaceAll('~1', '/').replaceAll('~0', '~')
    if (Array.isArray(node) && key.startsWith('@')) {
      const [field, value] = key.slice(1).split('=')
      const matches = node.filter(row => {
        try { return String(locate(row, '/' + field.split('.').join('/'))) === value } catch { return false }
      })
      if (matches.length === 1) return matches[0]
    }
    if (typeof node !== 'object' || node === null || !Object.hasOwn(node, key)) {
      throw new Error('种子引用不存在 ' + pointer)
    }
    return (node as Record<string, unknown>)[key]
  }, source)
  return value
}

function lookup(state: State, expression: string) {
  const [step, ...pointer] = expression.split('/')
  if (step === 'id') {
    const reference = pointer.join('/')
    for (const [id, label] of state.ids) if (label === reference) return id
    throw new Error('种子尚未保存稳定 ID ' + reference)
  }
  if (!state.results.has(step)) throw new Error('种子尚未保存结果 ' + step)
  return locate(state.results.get(step), pointer.length === 0 ? '' : '/' + pointer.join('/'))
}

function resolveValue(state: State, value: unknown): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('$:')) return lookup(state, value.slice(2))
    return value.replace(/\$\{([^}]+)\}/g, (_, expression: string) => {
      const substituted = lookup(state, expression)
      if (typeof substituted !== 'string' && typeof substituted !== 'number') throw new Error('路径引用必须是标量 ' + expression)
      return encodeURIComponent(String(substituted))
    })
  }
  if (Array.isArray(value)) return value.map(item => resolveValue(state, item))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveValue(state, item)]))
  }
  return value
}

export async function applySteps(instance: IsolatedInstance, steps: Step[], state: State = {
  results: new Map(), ids: new Map(),
}): Promise<State> {
  for (const { at, path, method, channel, body, save, ids } of steps) {
    if (at) await instance.setClock(at)
    const resolvedPath = String(resolveValue(state, path))
    const data = await instance.data(resolvedPath, { method, body: resolveValue(state, body), channel })
    if (save) {
      if (state.results.has(save)) throw new Error('种子重复保存结果 ' + save)
      state.results.set(save, data)
    }
    for (const [name, pointer] of Object.entries(ids ?? {})) {
      const id = locate(data, pointer)
      if (typeof id !== 'string' || !/^\d+$/.test(id)) throw new Error('种子对象 ID 必须是十进制字符串 ' + name)
      if (state.ids.has(id) || [...state.ids.values()].includes(name)) throw new Error('种子标识和 ID 必须一一对应 ' + name)
      state.ids.set(id, name)
    }
  }
  return state
}

async function observe(instance: IsolatedInstance, world: World, state: State) {
  const entries = Object.entries(world.observe)
  const values = await Promise.all(entries.map(([, path]) => instance.data(String(resolveValue(state, path)))))
  const results = Object.fromEntries(entries.map(([key], index) => [key, values[index]]))
  for (const { collection, id, identity } of world.stableEntityIds) {
    const rows = locate(results, collection)
    if (!Array.isArray(rows)) throw new Error('稳定标识数据源必须是列表 ' + collection)
    for (const row of rows) {
      const key = String(locate(row, id))
      const label = String(locate(row, identity))
      if (!state.ids.has(key)) state.ids.set(key, collection + '/' + label)
    }
  }
  const replaceIds = (_: string, value: unknown) => typeof value === 'string' ? state.ids.get(value) ?? value : value
  const projected = Object.fromEntries(Object.entries(world.project).map(([key, pointer]) => [key, locate(results, String(resolveValue(state, pointer)))]))
  return JSON.parse(JSON.stringify(projected, replaceIds)) as unknown
}

export async function buildWorld(options: {
  definition: string; jar: string; cache: string; log: string; reference: string;
}): Promise<{ template: string; disposition: 'built' | 'reused'; fingerprint: string }> {
  const source = await readFile(options.definition)
  const reference = await readFile(options.reference, 'utf8')
  const world = worldSchema.parse(parse(source.toString('utf8'), { merge: true }))
  const hash = createHash('sha256')
  const inputs = [source, await readFile(options.jar), reference,
    await readFile(new URL(import.meta.url)), await readFile(new URL('./instance.ts', import.meta.url)), await readFile(new URL('./seed-history.ts', import.meta.url)),
    JSON.stringify({ schema: world.schemaVersion, setupTime, anchorTime, zone: 'Asia/Shanghai', boundary: '04:00' })]
  for (const input of inputs) hash.update(createHash('sha256').update(input).digest())
  const fingerprint = hash.digest('hex')
  const location = join(options.cache, fingerprint)
  const template = join(location, 'planloom.db')
  if ((await stat(template).catch(() => undefined))?.isFile()) return { template, disposition: 'reused', fingerprint }
  await mkdir(options.cache, { mode: 0o700, recursive: true })

  await isolatedRoot(async root => {
    const instance = new IsolatedInstance(root, options.log)
    await instance.prepare(setupTime)
    let stableIds: Array<[string, string]>
    try {
      await instance.start(options.jar)
      await instance.configureBusinessDay()
      const state = await applySteps(instance, world.steps)
      if (world.history) {
        await writeHistory(instance, world.history.days, String(resolveValue(state, world.history.taskId)),
          String(resolveValue(state, world.history.activityTagId)));
      }
      await applySteps(instance, world.afterHistory, state)
      await instance.setClock(anchorTime)
      const actual = await observe(instance, world, state)
      const projection = options.log + '.projection.json'
      await writeFile(projection, json(actual), { mode: 0o600 })
      if (json(actual) !== json(JSON.parse(reference))) throw new Error('种子读回与审核快照不同 ' + projection)
      stableIds = [...state.ids]
    } finally {
      await instance.stop()
    }

    const database = join(instance.workspace, 'planloom.db')
    const walSize = (await stat(database + '-wal').catch(() => undefined))?.size ?? 0
    if (walSize !== 0) throw new Error('数据库停服后仍有未清理的 WAL，不能复制模板')
    const next = join(options.cache, '.building-' + crypto.randomUUID())
    await mkdir(next, { mode: 0o700 })
    try {
      await cp(database, join(next, 'planloom.db'))
      await writeFile(join(next, 'ids.json'), json(stableIds), { mode: 0o600 })
      await rename(next, location).catch(async error => {
        if (error.code !== 'EEXIST' && error.code !== 'ENOTEMPTY') throw error
        if (!(await stat(template)).isFile()) throw error
      })
    } finally {
      await rm(next, { recursive: true, force: true })
    }
  })
  return { template, disposition: 'built', fingerprint }
}

export async function copyWorld(instance: IsolatedInstance, template: string, instant = anchorTime) {
  const ids = await readWorldIds(template)
  await instance.prepare(instant)
  await cp(template, join(instance.workspace, 'planloom.db'), { errorOnExist: true, force: false })
  return { ids, results: new Map<string, unknown>() }
}

export async function readWorldIds(template: string) {
  const path = join(dirname(template), 'ids.json')
  const rows = parseEvidence(await readFile(path, 'utf8'), '检查或重新生成种子缓存 ' + path,
    z.array(z.tuple([z.string(), z.string()])))
  return new Map(rows)
}
