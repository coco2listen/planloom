import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { absoluteSetting, IsolatedInstance, isolatedRoot, midnightTime } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'
import { applySteps, buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', resolve(evals, '.cache'))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(outputRoot, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(outputRoot, 'world-clone-'))
console.log('评估证据 ' + evidence)

await isolatedRoot(async root => {
  const sources = {
    definition: join(evals, 'seeds', 'full-world.yaml'),
    reference: join(evals, 'expected', 'full-world.snap'),
    jar, cache, log: join(evidence, 'template.log'),
  }
  const template = await buildWorld(sources)
  const repeated = await buildWorld(sources)
  const changedDefinition = join(root, 'changed-world.yaml')
  await writeFile(changedDefinition, await readFile(sources.definition, 'utf8') + '\n# 验证定义指纹会更换模板。\n')
  const changed = await buildWorld({ ...sources, definition: changedDefinition, cache: join(root, 'cache') })

  const firstRoot = join(root, 'first')
  const secondRoot = join(root, 'second')
  await Promise.all([mkdir(firstRoot), mkdir(secondRoot)])
  const first = new IsolatedInstance(firstRoot, join(evidence, 'first.log'))
  const second = new IsolatedInstance(secondRoot, join(evidence, 'second.log'))
  const baseline = await copyWorld(first, template.template, midnightTime)
  const clone = await copyWorld(second, template.template)
  const shared = [...baseline.ids].find(([, label]) => label === 'task.shared')?.[0]
  if (!shared) throw new Error('种子未保存共享任务身份')

  try {
    await first.start(jar)
    await second.start(jar)
    const before = await first.data<{ task: { version: number } }>('/api/tasks/' + shared)
    const renamed = '同一任务的新名称'
    const overlay = [{
      path: '/api/tasks/${id/task.shared}/details',
      method: 'PATCH' as const, channel: 'WEB' as const,
      body: { baseVersion: before.task.version, name: renamed },
    }]
    await applySteps(first, overlay, baseline)

    const taskPath = '/api/tasks/' + shared
    const a = await first.data<{ task: { name: string; taskId: string } }>(taskPath)
    const b = await second.data<{ task: { name: string; taskId: string } }>(taskPath)
    const day = await first.data<{ currentBusinessDay: { businessDate: string }; nextBusinessDay: { businessDate: string } }>('/api/settings/business-day')
    const firstConfig = JSON.parse(await readFile(join(first.app, 'config.json'), 'utf8')) as { port: number }
    const secondConfig = JSON.parse(await readFile(join(second.app, 'config.json'), 'utf8')) as { port: number }
    await compareSnapshot(join(evals, 'expected', 'world-clone.snap'), evidence, {
      cache: {
        reuse: repeated.disposition,
        matchingFingerprint: repeated.fingerprint === template.fingerprint,
        changedDefinition: changed.disposition,
        fingerprintChanged: changed.fingerprint !== template.fingerprint,
      },
      businessDate: day.currentBusinessDay.businessDate,
      nextBusinessDate: day.nextBusinessDay.businessDate,
      environmentOverlay: { clock: midnightTime, source: '评估器' },
      stateOverlay: { name: a.task.name, identity: baseline.ids.get(a.task.taskId), source: 'WEB' },
      otherClone: { name: b.task.name, identity: clone.ids.get(b.task.taskId) },
      isolation: {
        distinctDatabase: (await first.verifyWorkspace()).database.path !== (await second.verifyWorkspace()).database.path,
        distinctPort: firstConfig.port !== secondConfig.port,
        distinctToken: await first.token() !== await second.token(),
        distinctPid: (await first.health()).pid !== (await second.health()).pid,
      },
    })
    console.log('Verified world-clone')
  } finally {
    await Promise.all([first.stop(), second.stop()])
  }
})
