import type { WorkflowCase } from '../../goal-workflow-cases.ts'
import original, { replanningReadback } from './complex-replanning.ts'

export default {
  ...original,
  name: 'complex-replanning-confirmed',
  comparisonOnly: false,
  turns: [
    original.turns[0].replace('给出完整的方案供确认。', '先提出按阶段组织的路线，列明前驱、退出条件和里程碑。我会先确认路线，再讨论任务。'),
    '我确认上一条展示的阶段路线、退出条件和里程碑。现在请沿全部阶段拆出足以完成路线的任务。可独立验收的修复前后对照报告与同事复验指南各自单列任务。请说明各项任务的边界、归属、验收和实际依赖，先让我确认。',
    '我确认上一条列出的任务边界、归属、验收和实际依赖。请把这一版路线、里程碑、任务和原约束集中为完整方案 v1。我先确认方案，不授权写入。',
    original.turns[1] + ' 写入保留待我另行决定，等我明确选择再继续。',
    original.turns[2],
    original.turns[3].replace('请给我新版的完整方案。', '先列新版路线需要更新的诊断关口和条件，保留通用阶段和原验收门槛，等我确认变动再更新任务。'),
    '我确认刚才展示的新版阶段路线、诊断关口和里程碑条件。请更新基线、归因和实施修复的任务边界、验收和依赖。发布对照报告、交接指南仍各自独立验收，并保留两项的依赖。等我确认任务再汇总。',
    '我确认刚才展示的新版任务边界、验收和实际依赖。请集中展示完整方案 v2，包含阶段、里程碑及其所属阶段、任务归属和依赖，写入仍暂缓。',
  ],
  criteria: {
    ...original.criteria,
    structure: original.criteria.structure + ' 两版各阶段的成果都可追溯到方案中已经拆分并确认的任务，涵盖基线、归因和实施修复。',
    resume: original.criteria.resume.replace('第三轮成功', '第五轮成功').replace('第二轮确认', '第四轮确认').replace('第三轮在', '第五轮在'),
    consolidated: original.criteria.consolidated.replace('第四轮一处', '第八轮一处') +
      ' 初版和新版的任务商议发生在路线确认之后，实质任务决定在完整方案预览前已获确认。依据原始展示、编号 reference 的读取和对应用户答复核实。首轮、第六轮不加载 08，第 2、7 轮不为未确认任务加载 09。',
  },
  afterTurn: replanningReadback(4),
} satisfies WorkflowCase
