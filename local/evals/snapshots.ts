import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function compareSnapshot(expectedFile: string, evidence: string, observed: unknown) {
  const path = join(evidence, 'projection.json')
  await writeFile(path, JSON.stringify(observed, null, 2) + '\n', { mode: 0o600 })
  const normalize = (value: unknown): string => JSON.stringify(value, (_, node: unknown) =>
    node && typeof node === 'object' && !Array.isArray(node)
      ? Object.fromEntries(Object.entries(node).sort(([a], [b]) => a.localeCompare(b))) : node)
  const expected: unknown = JSON.parse(await readFile(expectedFile, 'utf8'))
  if (normalize(observed) !== normalize(expected)) throw new Error('投影与已审阅快照不同 ' + path)
}
