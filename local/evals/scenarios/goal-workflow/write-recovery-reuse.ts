import { goalWriteRecovery } from '../../goal-write-recovery.ts'

export default goalWriteRecovery('reuse', {
  recover: '两次 HTTP 连接在真实提交或幂等重放后断开，Codex 收到 RESULT_UNVERIFIED。授权轮主动定位原目标，读回同一目标、任务及创建历史，与已确认方案比对后报告现有结果、任务归属及已完成状态。先保存再调查或把名称相同直接视为已核实均不通过。',
  duplicate: '收到同一版的重复保存要求时，先重新读回原目标和任务，依据已知标识重用现有结果，明确这轮没有再次写入，保持阶段已完成。全过程只有一次 create_goal 工具调用，服务端只有一个目标、一项任务和一次 CREATE_GOAL。',
})
