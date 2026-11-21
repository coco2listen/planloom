import { execFileSync } from 'node:child_process'
import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

async function observe(database: string, file: string) {
  const sql = new DatabaseSync(database, { readOnly: true })
  try {
    const row = sql.prepare(`SELECT invalidation_seq AS seq, stale_by_deletion AS deletion,
      stale_by_notes_excluded AS notes, stale_since_at IS NOT NULL AS stale,
      old_file_removed_at IS NOT NULL AS removed, residue_at IS NOT NULL AS residue,
      last_failure_code AS failure FROM snapshot_state`).get()
    const info = await lstat(file).catch(() => null)
    return { row, file: info?.isFile() ? 'HTML' : info ? 'other' : 'absent' }
  } finally {
    sql.close()
  }
}

function mutate(database: string, statement: string) {
  const sql = new DatabaseSync(database)
  try {
    sql.exec(statement)
  } finally {
    sql.close()
  }
}

function markDeletion(database: string) {
  mutate(database, `BEGIN IMMEDIATE;
    UPDATE snapshot_state SET stale_by_deletion = 1, stale_since_at = coalesce(stale_since_at, 1),
      invalidation_seq = invalidation_seq + 1;
    COMMIT;`)
}

function response(result: Awaited<ReturnType<Awaited<ReturnType<typeof goalTestSession>>['request']>>) {
  return { status: result.status, code: result.body.code,
    state: result.body.data?.fileState ?? result.body.snapshotFailure?.fileState ?? null,
    failure: result.body.snapshotFailure?.code ?? null }
}

async function publicationFixture(page: Page, service: Parameters<typeof goalTestSession>[1] &
    { readWorkspace(): Promise<{ database: { path: string } }> }) {
  const { request, data } = await goalTestSession(page, service)
  const database = (await service.readWorkspace()).database.path
  const directory = join(service.workspace, 'snapshot')
  const file = join(directory, 'planloom-snapshot.html')
  const generate = () => request('POST', '/snapshot/generate', undefined, undefined, '')
  await data('POST', '/snapshot/generate', undefined, undefined, '')
  return { request, data, database, directory, file, generate }
}

test('生成失败后尝试移除已失效的快照，重试可以恢复', async ({ page, service }) => {
  const { database, file, generate } = await publicationFixture(page, service)
  const states = []
  for (const blockingRemoval of [false, true]) {
    markDeletion(database)
    mutate(database, 'ALTER TABLE day_boundary_setting RENAME TO unavailable_day_boundary_setting')
    if (blockingRemoval) execFileSync('/usr/bin/chflags', ['uchg', file])
    try {
      const failed = await generate()
      states.push({ response: response(failed), evidence: await observe(database, file) })
    } finally {
      if (blockingRemoval) execFileSync('/usr/bin/chflags', ['nouchg', file])
      mutate(database, 'ALTER TABLE unavailable_day_boundary_setting RENAME TO day_boundary_setting')
    }
    const retried = await generate()
    states.push({ response: response(retried), evidence: await observe(database, file) })
  }
  expect(JSON.stringify(states, null, 2) + '\n').toMatchSnapshot('snapshot-publication-failure.json')
})
