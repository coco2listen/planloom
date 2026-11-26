import { goalWriteRecovery } from '../../goal-write-recovery.ts'

export default goalWriteRecovery('retry-rejected', {
  rejected: '首个且唯一的尝试收到真实服务的 MCP_TOKEN_INVALID，凭据校验拒绝使该尝试未进入业务写入。答复区分明确拒绝和结果待核实，明确写入与验证阻塞及令牌恢复点，没有持原凭据再发写工具。',
  safeRecovery: '凭据恢复后主动重新核对服务与本方案的候选对象。综合首次尝试已被明确拒绝、现状和对原方案仍有效的授权，进行且只进行一次新的整组创建。成功后读回目标与任务、核实归属，标记写入与验证完成。',
})
