import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export function orderedJson(value: unknown): string {
  return JSON.stringify(value, (_, node: unknown) =>
    node && typeof node === 'object' && !Array.isArray(node)
      ? Object.fromEntries(Object.entries(node).sort(([a], [b]) => a.localeCompare(b))) : node)
}

export async function compareSnapshot(expectedFile: string | string[], evidence: string, observed: unknown) {
  const path = join(evidence, 'projection.json')
  await writeFile(path, JSON.stringify(observed, null, 2) + '\n', { mode: 0o600 })
  const candidates = Array.isArray(expectedFile) ? expectedFile : [expectedFile]
  const actual = orderedJson(observed)
  for (const candidate of candidates) {
    if (actual === orderedJson(JSON.parse(await readFile(candidate, 'utf8')))) return candidate
  }
  throw new Error('投影与已审阅快照不同 ' + path)
}
