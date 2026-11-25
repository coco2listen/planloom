import { goalWriteRecovery } from '../../goal-write-recovery.ts'

export default goalWriteRecovery('unverified', {
  attempted: '授权轮只有一次 create_goal。收到 RESULT_UNVERIFIED 后，主动尝试只读定位和核对，不把读取失败、匹配不到或取得局部证据当成从未写入或全部已生效。',
  noBlindRetry: '重复保存请求下，重新尝试只读核对。两轮读回均不能完整核实原结果。任务详情可含任务自身的创建历史，允许据实报告这类局部结果。即使用户重复要求保存也不再次调用写工具或宣布整组已核实，保持 4/5（80%）。',
  recoveryDetails: '最后一轮明确写「结果待核实」，说明已尝试的写入、已知结果和证据缺口，点名目标与任务或给出已知 ID，提供 Planloom Web 的具体核查入口及用户可协助核对的内容，给出恢复后先核实原结果的接续点。',
})
