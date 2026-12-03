package com.planloom.execution.service;

import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.execution.model.dto.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.UpdateDispositionDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.vo.PlanItemTaskCompletionVO;

/**
 * 编排计划项执行层写入并读回最新的正式计划项。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface PlanItemExecutionWriteService {

    /**
     * 局部修改计划项执行反馈，当前生活计划项只支持修改备注，并读回完整的正式计划项。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本和待修改的反馈字段
     * @return 写入后读回的正式计划项及其执行层
     * @throws com.planloom.common.exception.BusinessException 计划项不存在、提交字段无效、备注已作废或版本冲突时
     */
    public DayPlanItemVO updateNote(long id, String key, UpdatePlanItemExecutionDTO request);

    /**
     * 写入计划项处置意愿并使用 MCP 权限读回正式计划项。
     *
     * @param id 计划项标识
     * @param key 幂等键
     * @param request 拟写入的处置意愿
     * @return 原操作的回执与当前正式计划项，重放时若计划项已移出则回执无计划项数据
     */
    public Receipt<DayPlanItemVO> updateDisposition(long id, String key, UpdateDispositionDTO request);

    /**
     * 修改计划项执行状态，可在同一事务停止该项绑定的计时，并读回完整的正式计划项。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本、目标状态及可选的待停止计时标识
     * @return 写入后读回的正式计划项及其执行层
     * @throws com.planloom.common.exception.BusinessException 计划项不存在、版本冲突、正在计时或新状态与有效时段不一致时
     */
    public DayPlanItemVO updateStatus(long id, String key, UpdateExecutionStatusDTO request);

    /**
     * 在同一事务内确认计划项执行及关联任务完成。
     *
     * @param id 计划项标识
     * @param key 幂等键
     * @param request 计时、执行版本与任务完成依据
     * @return 正式计划项与任务完成确认结果
     */
    public PlanItemTaskCompletionVO completeWithTask(long id, String key, CompletePlanItemWithTaskDTO request);

    /**
     * 按计划项执行层版本作废或恢复执行备注，并读回完整的正式计划项。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本
     * @param voided {@code true} 表示作废，{@code false} 表示恢复
     * @return 写入后读回的正式计划项及其执行层
     * @throws com.planloom.common.exception.BusinessException 计划项或备注不存在，或备注状态、版本不符时
     */
    public DayPlanItemVO setNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);
}
