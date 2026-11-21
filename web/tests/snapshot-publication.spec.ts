import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { lstat, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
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
    const info = await lstat(file).catch((failure: NodeJS.ErrnoException) => {
      if (failure.code !== 'ENOENT') throw failure
      return null
    })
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

function markDeletion(database: string, changes = '') {
  mutate(database, `BEGIN IMMEDIATE;
    ${changes}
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

test('关闭备注提交后生成失败，返回旧文件移除及残留的实际结果', async ({ page, service }) => {
  const fixture = await publicationFixture(page, service)
  const { database, file, data, request } = fixture
  await seedNote(fixture)
  const states = []
  for (const blockingRemoval of [false, true]) {
    const before = await data('GET', '/snapshot')
    if (blockingRemoval) {
      markDeletion(database)
      execFileSync('/usr/bin/chflags', ['uchg', file])
    }
    mutate(database, 'ALTER TABLE day_boundary_setting RENAME TO unavailable_day_boundary_setting')
    try {
      const updated = await request('PATCH', '/snapshot/settings', { baseVersion: before.version, includeNotes: false })
      const status = await data('GET', '/snapshot')
      states.push({ response: response(updated), setting: status.includeNotes,
        failure: status.lastFailure?.code, staleSinceAt: status.staleSinceAt,
        causes: status.staleCauses, residueFile: status.residue?.file.path === file,
        evidence: await observe(database, file),
        originalNote: await readFile(file, 'utf8').then(html => html.includes(privateNote), error => {
          if (error.code === 'ENOENT') return null
          throw error
        }) })
    } finally {
      if (blockingRemoval) execFileSync('/usr/bin/chflags', ['nouchg', file])
      mutate(database, 'ALTER TABLE unavailable_day_boundary_setting RENAME TO day_boundary_setting')
    }
    if (!blockingRemoval) {
      const status = await data('GET', '/snapshot')
      await data('PATCH', '/snapshot/settings', { baseVersion: status.version, includeNotes: true })
      await fixture.generate()
    }
  }
  expect(JSON.stringify(states, null, 2) + '\n').toMatchSnapshot('snapshot-notes-failed.json')
})

const privateNote = '需要从快照移除的备注'
const userCopy = '.planloom-snapshot-copy.html.tmp'
const originalClock = '2026-11-19T04:00:00Z'
const nextClock = '2026-11-19T04:01:00Z'
const restartClock = '2026-11-19T04:02:00Z'

async function seedNote(fixture: Awaited<ReturnType<typeof publicationFixture>>) {
  const schedule = await fixture.data('GET', '/schedule')
  const tag = schedule.activityTags.find((entry: { name: string }) => entry.name === '学习')
  await fixture.data('POST', '/days/2026-11-19/unplanned-activities', {
    activityTagId: tag.activityTagId, name: '学习调试',
  })
  mutate(fixture.database, `UPDATE unplanned_activity SET note = '${privateNote}' WHERE name = '学习调试'`)
  await fixture.data('POST', '/snapshot/generate', undefined, undefined, '')
}

function deleteNote(database: string) {
  markDeletion(database, "UPDATE unplanned_activity SET note = NULL WHERE name = '学习调试';")
}

async function fileFacts(directory: string, file: string) {
  const html = await readFile(file, 'utf8')
  const pending = (await readdir(directory)).filter(name => /^\.planloom-snapshot-\d+\.html\.tmp$/.test(name))
  return {
    time: html.match(/生成于 (2026-11-19 \d\d:\d\d)/)?.[1],
    note: html.includes(privateNote),
    pending: await Promise.all(pending.map(async name => (await readFile(join(directory, name), 'utf8')).includes(privateNote))),
    copy: (await readFile(join(directory, userCopy), 'utf8').catch(() => '')) === '用户副本',
  }
}

async function withPublicationBreakpoint<T>(port: number | undefined, mode: string,
  action: (checkpoint: { pause: () => Promise<void>; proceed: () => void; release: () => Promise<void> }) => Promise<T>) {
  if (!port) throw new Error('缺少隔离进程的调试端口')
  const debuggerFile = fileURLToPath(new URL('../../server/src/test/runtime/SnapshotPublicationBreakpoint.java', import.meta.url))
  const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin/java') : 'java'
  const listener = spawn(java, ['--add-modules', 'jdk.jdi', debuggerFile, String(port), mode],
    { stdio: ['pipe', 'pipe', 'inherit'] })
  const exited = once(listener, 'exit')
  const messages = createInterface({ input: listener.stdout })[Symbol.asyncIterator]()
  const readMessage = async (expected: string) => {
    if ((await messages.next()).value !== expected) throw new Error('未命中快照测试检查点 ' + mode)
  }
  const release = async () => {
    listener.stdin.end()
    await exited
  }
  try {
    await readMessage('ARMED')
    return await action({
      pause: () => readMessage('PAUSED'),
      proceed: () => listener.stdin.write('next\n'),
      release,
    })
  } finally {
    await release()
  }
}

test.describe('打包进程的 SQLite 发布边界', () => {
  test.describe.configure({ mode: 'parallel' })
  test.use({ debugSetup: true, initialClock: originalClock })

  test('一致读取后发生失效时丢弃旧临时文件，再读并发布新内容', async ({ page, service }) => {
    const fixture = await publicationFixture(page, service)
    const { database, directory, file, generate } = fixture
    await seedNote(fixture)
    await service.setClock(nextClock)
    const samples = []
    await withPublicationBreakpoint(service.debugPort, 'BEFORE_TRANSACTION', async ({ pause, proceed, release }) => {
      const pending = generate()
      await pause()
      deleteNote(database)
      samples.push({ phase: '失效已提交', db: await observe(database, file), html: await fileFacts(directory, file) })
      proceed()
      await pause()
      samples.push({ phase: '新临时文件待替换', db: await observe(database, file), html: await fileFacts(directory, file) })
      await release()
      samples.push({ phase: '新文件已发布', response: response(await pending),
        db: await observe(database, file), html: await fileFacts(directory, file) })
    })
    expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('snapshot-publication-invalidation.json')
  })

  test('生成读取旧设置后关闭备注，丢弃仍含备注的临时文件', async ({ page, service }) => {
    const fixture = await publicationFixture(page, service)
    const { database, directory, file, generate, request, data } = fixture
    await seedNote(fixture)
    const current = await data('GET', '/snapshot')
    await service.setClock(nextClock)
    const samples = []
    const update = { includeNotes: false, baseVersion: current.version }
    await withPublicationBreakpoint(service.debugPort, 'BEFORE_TRANSACTION', async ({ pause, proceed, release }) => {
      const pending = generate()
      await pause()
      const disabled = request('PATCH', '/snapshot/settings', update, undefined, 'disable-notes-concurrently')
      const committed = await waitForNotesSetting(data, disabled)
      samples.push({ phase: '关闭已提交', setting: committed,
        db: await observe(database, file), html: await fileFacts(directory, file) })
      proceed()
      await pause()
      samples.push({ phase: '新临时文件待替换', html: await fileFacts(directory, file) })
      await release()
      samples.push({ generated: response(await pending), updated: response(await disabled),
        db: await observe(database, file), html: await fileFacts(directory, file) })
    })
    expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('snapshot-notes-publication.json')
  })

  test('复核后 SQLite 拒绝并发失效写入，手动等待超时不记失败', async ({ page, service }) => {
    const fixture = await publicationFixture(page, service)
    const { database, directory, file, generate, data } = fixture
    await seedNote(fixture)
    await service.setClock(nextClock)
    const samples = []
    await withPublicationBreakpoint(service.debugPort, 'BEFORE_REPLACE', async ({ pause, release }) => {
      const pending = generate()
      await pause()
      let writer = 'committed'
      try {
        deleteNote(database)
      } catch (failure) {
        if (!(failure instanceof Error)) throw failure
        writer = failure.message
      }
      const waiting = response(await generate())
      const current = await data('GET', '/snapshot')
      samples.push({ writer, waiting, running: current.generationInProgress,
        db: await observe(database, file), html: await fileFacts(directory, file) })
      await release()
      samples.push({ response: response(await pending), db: await observe(database, file), html: await fileFacts(directory, file) })
    })
    deleteNote(database)
    samples.push({ db: await observe(database, file), html: await fileFacts(directory, file) })
    samples.push({ response: response(await generate()), db: await observe(database, file), html: await fileFacts(directory, file) })
    expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('snapshot-publication-mutex.json')
  })

  for (const [mode, phase] of [
    ['BEFORE_REPLACE', '替换前'],
    ['AFTER_REPLACE', '替换后提交前'],
    ['AFTER_COMMIT', '提交后'],
  ]) {
    test(`${phase}异常退出，重启按真实状态核实并清理受控 HTML`, async ({ page, service }) => {
      const fixture = await publicationFixture(page, service)
      const { database, directory, file, generate } = fixture
      await seedNote(fixture)
      await writeFile(join(directory, userCopy), '用户副本')
      deleteNote(database)
      await service.setClock(nextClock)

      let interrupted: string | undefined
      await withPublicationBreakpoint(service.debugPort, mode, async ({ pause }) => {
        const pending = generate().then(
          completed => 'HTTP ' + completed.status,
          () => '连接中断',
        )
        await pause()
        await service.crashProcess()
        interrupted = await pending
      })
      const crashed = { response: interrupted, db: await observe(database, file), html: await fileFacts(directory, file) }

      if (mode !== 'AFTER_COMMIT') await service.setClock(restartClock)
      await service.restartInitialized()
      const recovered = await waitForRecovery(fixture)
      expect(JSON.stringify({ crashed, recovered }, null, 2) + '\n')
        .toMatchSnapshot(`snapshot-publication-crash-${mode.toLowerCase()}.json`)
    })
  }

  test('文件替换成功但 SQLite 提交失败时保留失效，重启重新发布', async ({ page, service }) => {
    const fixture = await publicationFixture(page, service)
    const { database, directory, file, generate } = fixture
    await seedNote(fixture)
    deleteNote(database)
    mutate(database, `CREATE TABLE snapshot_commit_parent (id INTEGER PRIMARY KEY);
      CREATE TABLE snapshot_commit_child (parent_id INTEGER REFERENCES snapshot_commit_parent(id) DEFERRABLE INITIALLY DEFERRED);
      CREATE TRIGGER reject_snapshot_commit AFTER UPDATE OF last_success_at ON snapshot_state
      BEGIN INSERT INTO snapshot_commit_child VALUES (1); END;`)
    await service.setClock(nextClock)
    const failed = { response: response(await generate()), db: await observe(database, file), html: await fileFacts(directory, file) }
    mutate(database, 'DROP TRIGGER reject_snapshot_commit; DROP TABLE snapshot_commit_child; DROP TABLE snapshot_commit_parent;')
    await service.setClock(restartClock)
    await service.restartInitialized()
    const recovered = await waitForRecovery(fixture)
    expect(JSON.stringify({ failed, recovered }, null, 2) + '\n').toMatchSnapshot('snapshot-publication-commit-failed.json')
  })
})

async function waitForRecovery(fixture: Awaited<ReturnType<typeof publicationFixture>>) {
  const deadline = Date.now() + 5_000
  const { database, directory, file, data } = fixture
  while (true) {
    const status = await data('GET', '/snapshot')
    const html = await fileFacts(directory, file)
    if (status.fileState === 'CURRENT' && html.pending.length === 0 || Date.now() >= deadline) {
      return { state: status.fileState, db: await observe(database, file), html }
    }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

test.describe('原子替换不可用', () => {
  test.use({ faultAtomicSnapshot: true })

  test('JDK 收到 EXDEV 时保留未失效的旧 HTML 并返回明确原因', async ({ page, service }) => {
    const fixture = await publicationFixture(page, service)
    const { generate, database, directory, file } = fixture
    const original = await readFile(file)
    await writeFile(join(service.home, 'refuse-snapshot-rename'), '')
    await service.setClock(nextClock)
    const failed = response(await generate())
    expect(JSON.stringify({ failed, db: await observe(database, file),
      oldBytesPreserved: original.equals(await readFile(file)), pending: await fileFacts(directory, file).then(html => html.pending),
    }, null, 2) + '\n').toMatchSnapshot('snapshot-publication-atomic-unavailable.json')
  })
})

async function waitForNotesSetting(data: Awaited<ReturnType<typeof goalTestSession>>['data'],
  write: ReturnType<Awaited<ReturnType<typeof goalTestSession>>['request']>) {
  for (let count = 0; count < 50; count++) {
    const current = await data('GET', '/snapshot')
    if (!current.includeNotes) return { includeNotes: current.includeNotes, version: current.version,
      fileState: current.fileState, causes: current.staleCauses }
    const failed = await Promise.race([write, new Promise<undefined>(resolve => setTimeout(resolve, 100))])
    if (failed) throw new Error('关闭备注提前返回 ' + JSON.stringify(response(failed)))
  }
  throw new Error('关闭备注未在文件替换前提交')
}
