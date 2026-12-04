package com.planloom.execution.service;

import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.execution.model.dto.RecordActivityResultDTO;
import com.planloom.execution.model.dto.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.CreatePlanItemSegmentDTO;
import com.planloom.execution.model.dto.CreateQuickFeedbackDTO;
import com.planloom.execution.model.dto.CreateScheduleActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivitySegmentDTO;
import com.planloom.execution.model.dto.StartPlanItemTimerDTO;
import com.planloom.execution.model.dto.StartUnplannedActivityTimerDTO;
import com.planloom.execution.model.dto.StopTimerDTO;
import com.planloom.execution.model.dto.UpdateExecutionSegmentDTO;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.dto.UpdateDispositionDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.UpdateQuickFeedbackDTO;
import com.planloom.execution.model.dto.UpdateUnplannedActivityDTO;
import com.planloom.execution.model.enums.ExecutionFact;
import com.planloom.execution.model.enums.ExecutionDeletionTarget;
import com.planloom.execution.model.vo.ExecutionDeletionVO;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionWriteResultVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 提供计划项执行层、计划外活动和全局计时的读取与事务写入能力。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface ExecutionService {
    /**
     * 按准确对象及操作记录的受影响业务日期核实永久删除事实。
     *
     * @param operationAffectedBusinessDate 删除操作影响的业务日期
     * @param type 要核实的对象类型
     * @param id 对象标识
     * @return 最新的删除元数据，无对应证据时为空
     */
    public ExecutionDeletionVO deletion(LocalDate operationAffectedBusinessDate, ExecutionDeletionTarget type, long id);

    /**
     * 在当前规划空间核实 Web 执行请求是否已经提交。
     *
     * @param <S> 路径作用范围类型
     * @param <R> 写入请求类型
     * @param operation 原写入的接口操作标识
     * @param scope 原写入的路径范围
     * @param key 原写入的幂等键
     * @param request 绑定为原 DTO 的请求体
     * @return 原请求的提交状态
     * @throws com.planloom.common.exception.BusinessException 原请求用途、内容、作用范围或渠道不符
     */
    public <S, R> ExecutionWriteResultVO readWriteResult(ExecutionWriteOperation<S, R> operation, S scope, String key,
        R request);

    /**
     * 为新发布或新增的正式计划项初始化执行状态。
     *
     * @param planItemId 正式计划项标识
     * @param now 本次操作的时间戳
     */
    public void initialize(long planItemId, Instant now);

    /**
     * 读取指定计划项的执行状态、备注和执行时段。
     *
     * @param planItemId 正式计划项标识
     * @param title 计划项标题，用于展示执行时段归属
     * @param ownerDate 原计划日期
     * @return 计划项的执行层数据
     */
    public PlanItemExecutionVO planItemExecution(long planItemId, String title, LocalDate ownerDate);

    /**
     * 批量读取执行层，并将计划项标题用于时段归属展示。
     *
     * @param titles 按计划项标识索引的标题
     * @param ownerDate 原计划日期
     * @return 按计划项标识索引的执行层数据
     */
    public Map<Long, PlanItemExecutionVO> planItemExecutions(Map<Long, String> titles, LocalDate ownerDate);

    /**
     * 确定指定计划项具有哪些限制计划层编辑的有效执行事实。
     *
     * @param planItemId 正式计划项标识
     * @return 有效执行事实类型列表
     */
    public List<ExecutionFact> facts(long planItemId);

    /**
     * 读取指定业务日期的计划外活动及其操作提示。
     *
     * @param date 目标业务日期
     * @param currentDate 当前业务日期，用于判断活动的可用操作
     * @param mcp 是否为 MCP 调用，用于生成该渠道的操作提示
     * @return 该日期的计划外活动列表
     */
    public List<UnplannedActivityVO> unplannedActivities(LocalDate date, LocalDate currentDate, boolean mcp);

    /**
     * 读取既有计划外活动的复习关联及作废状态。
     *
     * @param activityId 计划外活动标识
     * @return 承载复习达标需要的活动事实
     * @throws com.planloom.common.exception.BusinessException 计划外活动不存在
     */
    public ReviewCarrierFacts reviewCarrier(long activityId);

    /**
     * 计划外活动对复习达标公开的事实。
     *
     * @author silas
     * @since 2026-11-21
     */
    record ReviewCarrierFacts(LocalDate date, Long taskId, Long sequenceId, Integer round, boolean voided) {
    }

    /**
     * 读取复盘中的计划外活动及适用于复盘的操作。
     *
     * @param date 所选业务日期
     * @param mcp 是否为 MCP 请求
     * @return 当日计划外活动及其执行时段
     */
    public List<UnplannedActivityVO> unplannedActivitiesForReview(LocalDate date, boolean mcp);

    /**
     * 读取当前全局计时及其归属。
     *
     * @return 正在计时的时段，无计时时为空
     */
    public Optional<ExecutionSegmentVO> runningTimer();

    /**
     * 读取全局计时的修订标识，供读取执行数据的页面判断是否需要刷新。
     *
     * @return 不透明的修订标识，无计时时为空
     */
    public Optional<String> runningTimerRevision();

    /**
     * 读取实际开始于指定业务日的执行时段，包含作废和运行中的时段。
     *
     * @param date 实际开始的业务日期
     * @return 按实际开始时刻和标识排序的执行时段
     */
    public List<ExecutionSegmentVO> executionSegmentsOn(LocalDate date);

    /**
     * 读取已有作息卡的执行记录，或为当前作息卡建立独立记录。
     *
     * @param date 作息卡的业务日期
     * @param key 幂等键
     * @param request 作息卡的活动标签和时段
     * @return 可保存备注或计时的作息活动
     * @throws com.planloom.common.exception.BusinessException 卡片时段不匹配有效作息
     */
    public UnplannedActivityVO ensureScheduleActivity(LocalDate date, String key, CreateScheduleActivityDTO request);

    /**
     * 在今天或过去的业务日记录活动，并可在同一事务补录执行时段。
     *
     * @param date 目标业务日期
     * @param key 客户端提交的幂等键
     * @param request 活动数据及可选的补录时段
     * @return 新增的计划外活动
     * @throws com.planloom.common.exception.BusinessException 日期尚未开放、关联引用无效或时段无效、重叠时
     */
    public UnplannedActivityVO createUnplannedActivity(LocalDate date, String key, CreateUnplannedActivityDTO request);

    /**
     * 修改计划外活动的名称、标签或备注，按基准版本校验本次修改字段。
     *
     * @param id 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本及要更新的字段
     * @return 修改后的计划外活动
     * @throws com.planloom.common.exception.BusinessException 活动不存在或已作废、版本冲突或提交字段无效时
     */
    public UnplannedActivityVO updateUnplannedActivity(long id, String key, UpdateUnplannedActivityDTO request);

    /**
     * 记录本次活动结果，绑定本次停止的计时，按需原子完成关联任务。
     *
     * @param id 活动标识
     * @param key 幂等键
     * @param request 活动结果及版本
     * @return 更新后的活动
     */
    public UnplannedActivityVO recordActivityResult(long id, String key, RecordActivityResultDTO request);

    /**
     * 在复习达标的同一个事务中记录承载记录的本次完成结果。
     *
     * @param planItem 是否为复习计划项
     * @param id 承载记录标识
     * @param version 承载记录版本
     * @param segmentId 要停止的运行计时
     * @param operation 达标审计操作
     * @param now 确认时刻
     */
    public void completeReviewCarrier(boolean planItem, long id, long version, String segmentId,
        long operation, Instant now);

    /**
     * 只撤回该次达标写入且尚未重新修改的执行结果。已结束的计时保留。
     *
     * @param planItem 承载记录是否为计划项
     * @param id 承载记录标识
     * @param originalOperation 写入达标的操作标识
     * @param operation 撤销达标的操作标识
     * @param now 撤销时刻
     */
    public void undoReviewCarrierCompletion(boolean planItem, long id, long originalOperation,
        long operation, Instant now);

    /**
     * 修改关联任务的计划外活动处置意愿。
     *
     * @param id 活动标识
     * @param key 幂等键
     * @param request 拟写入的处置意愿
     * @return 原操作的回执与适用于 MCP 的当前活动
     * @throws com.planloom.common.exception.BusinessException 活动失效、未关联任务时
     */
    public Receipt<UnplannedActivityVO> updateUnplannedActivityDisposition(long id, String key,
        UpdateDispositionDTO request);

    /**
     * 作废活动时一并作废有效时段，恢复时只检查并恢复随活动作废的时段。
     *
     * @param id 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本
     * @param voided {@code true} 表示作废，{@code false} 表示恢复
     * @return 变更作废状态后的计划外活动
     * @throws com.planloom.common.exception.BusinessException 活动状态或版本不符、仍在计时或恢复的时段有重叠时
     */
    public UnplannedActivityVO setActivityVoided(long id, String key, VersionedActionDTO request, boolean voided);

    /**
     * 按归属活动的版本作废或恢复执行备注。
     *
     * @param id 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 归属活动的基准版本
     * @param voided {@code true} 表示作废，{@code false} 表示恢复
     * @return 包含最新备注状态的计划外活动
     * @throws com.planloom.common.exception.BusinessException 活动无效、备注不存在或备注状态、版本不符时
     */
    public UnplannedActivityVO setActivityNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);

    /**
     * 局部修改计划项执行反馈，当前生活计划项只支持修改备注。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本和待修改的反馈字段
     * @param now 本次请求的业务时刻
     * @throws com.planloom.common.exception.BusinessException 计划项不存在、提交字段无效、备注已作废或版本冲突时
     */
    public void updatePlanItemExecution(long id, String key, UpdatePlanItemExecutionDTO request, Instant now);

    /**
     * 修改计划项处置意愿。
     *
     * @param id 计划项标识
     * @param key 幂等键
     * @param request 拟写入的处置意愿
     * @param now 本次请求的业务时刻
     * @return 原操作标识
     * @throws com.planloom.common.exception.BusinessException 计划项不在当前计划、日期未开放或字段不适用时
     */
    public long updatePlanItemDisposition(long id, String key, UpdateDispositionDTO request, Instant now);

    /**
     * 修改计划项执行状态，可在同一事务停止该项绑定的计时。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本、目标状态及可选的待停止计时标识
     * @throws com.planloom.common.exception.BusinessException 计划项不存在、版本冲突、正在计时或新状态与有效时段不一致时
     */
    public void updatePlanItemStatus(long id, String key, UpdateExecutionStatusDTO request);

    /**
     * 在组合动作的写事务内停止绑定计时并确认执行状态。
     *
     * @param id 当前计划项标识
     * @param request 执行版本与计时依据
     * @param operation 组合动作的共用操作记录
     * @param now 同一业务时刻
     * @return 需要确认完成的关联任务
     */
    public long completeLinkedTaskItem(long id, CompletePlanItemWithTaskDTO request, long operation, Instant now);

    /**
     * 按计划项执行层版本作废或恢复执行备注。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本
     * @param voided {@code true} 表示作废，{@code false} 表示恢复
     * @throws com.planloom.common.exception.BusinessException 计划项或备注不存在，或备注状态、版本不符时
     */
    public void setPlanItemNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);

    /**
     * 添加快捷反馈，并可在同一事务作废已确认的互斥反馈。
     *
     * @param id 计划项标识
     * @param key 幂等键
     * @param request 反馈内容及替换依据
     * @return 新建的反馈
     * @throws com.planloom.common.exception.BusinessException 反馈重复、互斥、版本或有效状态变化时
     */
    public QuickFeedbackVO createQuickFeedback(long id, String key, CreateQuickFeedbackDTO request);

    /**
     * 按快捷反馈自身的版本修改附加信息。
     *
     * @param id 反馈标识
     * @param key 幂等键
     * @param request 基准版本与修改字段
     * @return 修改后的反馈
     * @throws com.planloom.common.exception.BusinessException 版本变化、反馈已作废或字段不适用时
     */
    public QuickFeedbackVO updateQuickFeedback(long id, String key, UpdateQuickFeedbackDTO request);

    /**
     * 作废或恢复快捷反馈，恢复前重新检查同类与互斥记录。
     *
     * @param id 反馈标识
     * @param key 幂等键
     * @param request 基准版本
     * @param voided 是否作废
     * @return 修改后的反馈
     * @throws com.planloom.common.exception.BusinessException 版本、作废状态或互斥关系变化时
     */
    public QuickFeedbackVO setQuickFeedbackVoided(long id, String key, VersionedActionDTO request, boolean voided);

    /**
     * 以服务端时刻开始计划项计时，可同时停止绑定的旧计时。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本、恢复执行确认及可选的待停止计时标识
     * @return 新开始的执行时段
     * @throws com.planloom.common.exception.BusinessException 计划项不存在、日期或状态不允许计时、版本冲突或计时绑定不匹配时
     */
    public ExecutionSegmentVO startPlanItemTimer(long id, String key, StartPlanItemTimerDTO request);

    /**
     * 用原幂等键、目标和请求内容核实已提交的计时操作。
     *
     * @param id 原操作目标标识
     * @param key 原请求的幂等键
     * @param request 原请求的数据
     * @return 操作所影响的执行时段，无匹配记录时为空
     */
    public ExecutionSegmentVO readStartPlanItemTimerResult(long id, String key, StartPlanItemTimerDTO request);

    /**
     * 以服务端时刻开始活动计时，可同时停止绑定的旧计时。
     *
     * @param id 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本及可选的待停止计时标识
     * @return 新开始的执行时段
     * @throws com.planloom.common.exception.BusinessException 活动不存在或已作废、日期不允许计时或计时绑定不匹配时
     */
    public ExecutionSegmentVO startActivityTimer(long id, String key, StartUnplannedActivityTimerDTO request);

    /**
     * 用原幂等键、目标和请求内容核实已提交的计时操作。
     *
     * @param id 原操作目标标识
     * @param key 原请求的幂等键
     * @param request 原请求的数据
     * @return 操作所影响的执行时段，无匹配记录时为空
     */
    public ExecutionSegmentVO readStartActivityTimerResult(long id, String key, StartUnplannedActivityTimerDTO request);

    /**
     * 停止当前计时，使用服务端时间或提交的结束时刻。
     *
     * @param id 执行时段标识
     * @param key 客户端提交的幂等键
     * @param request 时段基准版本和可选的修正结束时刻
     * @return 已结束的执行时段
     * @throws com.planloom.common.exception.BusinessException 计时已变化、版本不符或结束时刻无效时
     */
    public ExecutionSegmentVO stopTimer(long id, String key, StopTimerDTO request);

    /**
     * 用原幂等键、目标和请求内容核实已提交的计时操作。
     *
     * @param id 原操作目标标识
     * @param key 原请求的幂等键
     * @param request 原请求的数据
     * @return 操作所影响的执行时段，无匹配记录时为空
     */
    public ExecutionSegmentVO readStopTimerResult(long id, String key, StopTimerDTO request);

    /**
     * 为计划项补录已结束的执行时段，可在同一事务更新执行状态。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本、起止时刻和可选的状态更新
     * @return 补录的执行时段
     * @throws com.planloom.common.exception.BusinessException 计划项不存在、版本冲突或时段无效、重叠时
     */
    public ExecutionSegmentVO createPlanItemSegment(long id, String key, CreatePlanItemSegmentDTO request);

    /**
     * 为计划外活动补录已结束的执行时段。
     *
     * @param id 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本和补录的起止时刻
     * @return 补录的执行时段
     * @throws com.planloom.common.exception.BusinessException 活动不存在或已作废、版本冲突或时段无效、重叠时
     */
    public ExecutionSegmentVO createActivitySegment(long id, String key, CreateUnplannedActivitySegmentDTO request);

    /**
     * 修正有效且已结束的时段，重新校验起止时刻与重叠情况。
     *
     * @param id 执行时段标识
     * @param key 客户端提交的幂等键
     * @param request 时段基准版本和修正后的起止时刻
     * @return 修正后的执行时段
     * @throws com.planloom.common.exception.BusinessException 时段不存在、已作废或仍在计时，版本冲突或新时段无效、重叠时
     */
    public ExecutionSegmentVO updateSegment(long id, String key, UpdateExecutionSegmentDTO request);

    /**
     * 单独作废已结束的执行时段，或在重新校验重叠后恢复。
     *
     * @param id 执行时段标识
     * @param key 客户端提交的幂等键
     * @param request 时段基准版本
     * @param voided {@code true} 表示作废，{@code false} 表示恢复
     * @return 变更作废状态后的执行时段
     * @throws com.planloom.common.exception.BusinessException 时段状态或版本不符、归属活动已作废或恢复的时段有重叠时
     */
    public ExecutionSegmentVO setSegmentVoided(long id, String key, VersionedActionDTO request, boolean voided);

    /**
     * 永久删除已结束的执行时段，清理归属与修订。
     *
     * @param id 时段标识
     * @param key 客户端提交的幂等键
     * @param baseVersion 删除所依据的版本
     */
    public void deleteSegment(long id, String key, long baseVersion);

    /**
     * 永久删除快捷反馈及其修订。
     *
     * @param id 反馈标识
     * @param key 客户端提交的幂等键
     * @param baseVersion 删除所依据的版本
     */
    public void deleteQuickFeedback(long id, String key, long baseVersion);

    /**
     * 永久删除计划项执行备注及其修订。
     *
     * @param id 计划项标识
     * @param key 客户端提交的幂等键
     * @param baseVersion 删除所依据的执行层版本
     */
    public void deletePlanItemNote(long id, String key, long baseVersion);

    /**
     * 永久删除计划外活动执行备注及其修订。
     *
     * @param id 活动标识
     * @param key 客户端提交的幂等键
     * @param baseVersion 删除所依据的活动版本
     */
    public void deleteActivityNote(long id, String key, long baseVersion);

    /**
     * 在外层永久删除事务内，清除指定时段及其归属、修订与历史内容。
     *
     * @param segment 已读取的执行时段
     * @param ownerDate 承载该时段的计划项或计划外活动的所属业务日期
     * @param operation 关联的删除操作
     * @param now 本次请求的业务时刻
     */
    public void deleteSegmentFacts(ExecutionSegment segment, LocalDate ownerDate, long operation, Instant now);
}
