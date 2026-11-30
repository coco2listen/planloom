import type { SpawnSyncReturns } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod/v4'
import { absoluteSetting } from './instance.ts'

export async function evidenceRoot(evals: string) {
  const root = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
  await mkdir(root, { recursive: true, mode: 0o700 })
  return root
}

export async function evidenceDirectory(evals: string, prefix: string) {
  const directory = await mkdtemp(join(await evidenceRoot(evals), prefix + '-'))
  console.log('评估证据 ' + directory)
  return directory
}

export function parseEvidence<T>(text: string, label: string, schema: z.ZodType<T>): T {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (cause) {
    throw new Error(label + '：无效 JSON', { cause })
  }
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    const fields = parsed.error.issues.map(issue => issue.path.join('.') || '<根>').join('、')
    throw new Error(label + '：证据结构不符，检查 ' + fields, { cause: parsed.error })
  }
  return parsed.data
}

export const installStatus = z.object({
  clients: z.array(z.object({ client: z.string(), mcp: z.object({ state: z.string() }), skills: z.object({ state: z.string() }) })),
  recordedDirectory: z.object({ path: z.string() }),
})
const installation = z.object({
  items: z.array(z.object({ client: z.string(), kind: z.string(), outcome: z.string() })),
  status: installStatus,
})

export async function installationReceipt(result: SpawnSyncReturns<string>, directory: string) {
  const path = join(directory, 'install.json')
  await Promise.all([
    writeFile(path, result.stdout ?? '', { mode: 0o600 }),
    writeFile(join(directory, 'install.stderr'), result.stderr ?? '', { mode: 0o600 }),
  ])
  if (result.error || result.status !== 0) {
    throw new Error('安装入口退出 ' + (result.status ?? result.signal) + '，见 ' + directory, { cause: result.error })
  }
  return parseEvidence(result.stdout, '安装回执 ' + path, installation)
}

export function jsonLines<T>(text: string, path: string, allowPartial: boolean): T[] {
  const rows: T[] = []
  const lines = text.split('\n')
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue
    try {
      rows.push(JSON.parse(line) as T)
    } catch (cause) {
      const location = path + ':' + (index + 1)
      if (allowPartial && index === lines.length - 1 && rows.length > 0) {
        console.warn(location + '：末行不完整，保留前面的记录')
        break
      }
      throw new Error(location + '：无效 JSONL 记录', { cause })
    }
  }
  return rows
}
