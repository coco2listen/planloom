import { expect, test } from 'vitest'
import { acceptsConfirmedPlan, readConfirmedPlan } from '../evals/goal-planning-journey.ts'

const answer = `
交付值班交接包｜一份校核后可交接的巡检清单｜接班人可用清单逐项核对设备｜仅限设备巡检

| 阶段 | 直接前置阶段 | 退出条件引用里程碑 | 退出条件 |
|---|---|---|---|
| 准备 | 无 | 样例巡检表 | 样例巡检表可复核 |
| 交付 | 准备 | 无 | 无 |

| 里程碑 | 所属阶段 | 里程碑验收条件 |
|---|---|---|
| 样例巡检表 | 准备 | 覆盖全部巡检项 |

| 任务 | 归属 | 父任务 | 直接前置任务 | 成果 | 执行范围 | 完成标准 | 估工 | 依赖原因 |
|---|---|---|---|---|---|---|---|---|
| 整理设备清单 | 目标直属 | 无 | 无 | 设备清单 | 当班设备 | 每台设备有唯一编号 | 无 | 无 |
| 复核巡检表 | 准备 / 样例巡检表 | 无 | 整理设备清单 | 复核记录 | 样例巡检表 | 每个巡检项都能找到对应设备 | 20 分钟 | 需要用设备编号校对巡检项 |
| 归档样例 | 继承 | 复核巡检表 | 无 | 样例归档副本 | 本次复核样例 | 值班资料夹内能打开副本 | 无 | 无 |
`

test('授权前核对用户看见的关系，错误关系即使名称全也不放行', () => {
  const responses = {
    complete: answer,
    reversedPhase: answer.replace('| 准备 | 无 | 样例巡检表 |', '| 准备 | 交付 | 样例巡检表 |')
      .replace('| 交付 | 准备 | 无 | 无 |', '| 交付 | 无 | 无 | 无 |'),
    milestoneInWrongPhase: answer.replace('| 样例巡检表 | 准备 | 覆盖全部巡检项 |', '| 样例巡检表 | 交付 | 覆盖全部巡检项 |'),
    taskInWrongPhase: answer.replace('| 准备 / 样例巡检表 |', '| 交付 / 样例巡检表 |'),
    missingParent: answer.replace('| 归档样例 | 继承 | 复核巡检表 |', '| 归档样例 | 目标直属 | 无 |'),
    reversedDependency: answer.replace('| 整理设备清单 | 目标直属 | 无 | 无 |', '| 整理设备清单 | 目标直属 | 无 | 复核巡检表 |')
      .replace('| 准备 / 样例巡检表 | 无 | 整理设备清单 |', '| 准备 / 样例巡检表 | 无 | 无 |'),
  }
  const observed = Object.fromEntries(Object.entries(responses)
    .map(([scenario, response]) => [scenario, acceptsConfirmedPlan(readConfirmedPlan(response))]))
  expect(observed).toMatchInlineSnapshot(`
    {
      "complete": true,
      "milestoneInWrongPhase": false,
      "missingParent": false,
      "reversedDependency": false,
      "reversedPhase": false,
      "taskInWrongPhase": false,
    }
  `)
})
