import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { absoluteSetting } from './instance.ts'
import { buildWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const name = process.argv[2] ?? 'blank-world'
if (name !== 'blank-world' && name !== 'full-world') throw new Error('未知世界 ' + name)
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', resolve(evals, '.cache'))
const result = await buildWorld({
  definition: resolve(evals, 'seeds', name + '.yaml'),
  reference: resolve(evals, 'expected', name + '.snap'),
  jar: absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar')),
  cache,
  log: resolve(cache, name + '.log'),
})
console.log(name, result.disposition, result.fingerprint)
