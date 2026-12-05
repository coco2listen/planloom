package com.planloom.execution.controller;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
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
import com.planloom.execution.model.dto.UpdateDispositionDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.UpdateQuickFeedbackDTO;
import com.planloom.execution.model.dto.UpdateUnplannedActivityDTO;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.PlanItemTaskCompletionVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.UnplannedActivityDeletionService;
import com.planloom.execution.model.vo.UnplannedActivityDeletionPreviewVO;
import com.planloom.execution.service.PlanItemExecutionWriteService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.recordId;

/**
 * 提供执行反馈、时段计时和计划外活动的 HTTP 写入接口。
 *
 * @author silas
 * @since 2026-11-20
 */
@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ExecutionController {
    private final ExecutionService execution;
    private final UnplannedActivityDeletionService activityDeletion;
    private final PlanItemExecutionWriteService planItemExecution;

    /**
     * 读取作息卡的执行记录，必要时为该卡建立记录。
     *
     * @param date 作息卡的业务日期
     * @param request 作息卡的活动标签和时段
     * @return 封装作息卡执行记录的成功响应
     * @throws BusinessException 卡片时段不匹配有效作息
     */
    @PostMapping("/days/{businessDate}/schedule-activities")
    public Result<UnplannedActivityVO> ensureScheduleActivity(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody CreateScheduleActivityDTO request) {

        return Result.success(execution.ensureScheduleActivity(date, request));
    }

    /**
     * 在今天或过去的业务日记录活动，并可在同一事务补录执行时段。
     *
     * @param date 目标业务日期
     * @param request 活动数据及可选的补录时段
     * @return 封装新增的计划外活动的成功响应
     * @throws BusinessException 日期尚未开放、关联引用无效或时段无效、重叠时
     */
    @PostMapping("/days/{businessDate}/unplanned-activities")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<UnplannedActivityVO> createUnplannedActivity(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody CreateUnplannedActivityDTO request) {

        return Result.success(execution.createUnplannedActivity(date, request));
    }

    /**
     * 修改计划外活动的名称、标签或备注，按基准版本校验本次修改字段。
     *
     * @param activityId 计划外活动标识
     * @param request 活动基准版本及要更新的字段
     * @return 封装修改后的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动不存在或已作废、版本冲突或提交字段无效时
     */
    @PatchMapping("/unplanned-activities/{unplannedActivityId}")
    public Result<UnplannedActivityVO> updateUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody UpdateUnplannedActivityDTO request) {

        return Result.success(execution.updateUnplannedActivity(recordId(activityId), request));
    }

    /**
     * 记录活动的本次结果。
     *
     * @param activityId 活动标识
     * @param request 本次结果及版本
     * @return 写入后的活动
     */
    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-result")
    public Result<UnplannedActivityVO> recordActivityResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody RecordActivityResultDTO request) {

        return Result.success(execution.recordActivityResult(recordId(activityId), request));
    }

    /**
     * 经 MCP 写入关联任务的活动处置意愿。
     *
     * @param activityId 计划外活动标识
     * @param request 拟写入的处置意愿
     * @param response 承载操作标识的 HTTP 响应
     * @return 当前的计划外活动
     * @throws BusinessException 活动失效或未关联任务时
     */
    @PatchMapping("/unplanned-activities/{unplannedActivityId}/disposition")
    public Result<UnplannedActivityVO> updateUnplannedActivityDisposition(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody UpdateDispositionDTO request) {

        return Result.success(execution.updateUnplannedActivityDisposition(recordId(activityId), request));
    }

    /**
     * 作废计划外活动及其有效时段，活动仍在计时时拒绝作废。
     *
     * @param activityId 计划外活动标识
     * @param request 活动基准版本
     * @return 封装变更作废状态后的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动状态或版本不符、仍在计时或恢复的时段有重叠时
     */
    @PostMapping("/unplanned-activities/{unplannedActivityId}/void")
    public Result<UnplannedActivityVO> voidUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityVoided(recordId(activityId), request, true));
    }

    /**
     * 恢复活动及随它作废的时段，恢复前检查有效执行时段是否重叠。
     *
     * @param activityId 计划外活动标识
     * @param request 活动基准版本
     * @return 封装变更作废状态后的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动状态或版本不符、仍在计时或恢复的时段有重叠时
     */
    @PostMapping("/unplanned-activities/{unplannedActivityId}/restore")
    public Result<UnplannedActivityVO> restoreUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityVoided(recordId(activityId), request, false));
    }

    /**
     * 作废计划外活动的执行备注。
     *
     * @param activityId 计划外活动标识
     * @param request 归属活动的基准版本
     * @return 封装包含最新备注状态的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动无效、备注不存在或备注状态、版本不符时
     */
    @PostMapping("/unplanned-activities/{unplannedActivityId}/note/void")
    public Result<UnplannedActivityVO> voidUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityNoteVoided(recordId(activityId), request, true));
    }

    /**
     * 恢复计划外活动已作废的执行备注。
     *
     * @param activityId 计划外活动标识
     * @param request 归属活动的基准版本
     * @return 封装包含最新备注状态的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动无效、备注不存在或备注状态、版本不符时
     */
    @PostMapping("/unplanned-activities/{unplannedActivityId}/note/restore")
    public Result<UnplannedActivityVO> restoreUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityNoteVoided(recordId(activityId), request, false));
    }

    /**
     * 局部修改计划项执行备注和处置意愿，生活计划项只支持修改备注。
     *
     * @param planItemId 正式计划项标识
     * @param request 执行层基准版本和待修改字段
     * @return 封装写入后读回的正式计划项的成功响应
     * @throws BusinessException 路径标识无效、计划项不存在、提交字段无效、备注已作废或版本冲突时
     */
    @PatchMapping("/plan-items/{planItemId}/execution")
    public Result<DayPlanItemVO> updatePlanItemExecution(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody UpdatePlanItemExecutionDTO request) {

        return Result.success(planItemExecution.updateNote(recordId(planItemId), request));
    }

    /**
     * 经 MCP 写入正式计划项的处置意愿。
     *
     * @param planItemId 计划项标识
     * @param request 拟写入的处置意愿
     * @param response 承载操作标识的 HTTP 响应
     * @return 当前的正式计划项，重放时若该项已移出则返回空数据
     * @throws BusinessException 新写入时当前计划不含该项、日期未开放或字段不适用时
     */
    @PatchMapping("/plan-items/{planItemId}/disposition")
    public Result<DayPlanItemVO> updatePlanItemDisposition(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody UpdateDispositionDTO request) {

        return Result.success(planItemExecution.updateDisposition(recordId(planItemId), request));
    }

    /**
     * 修改计划项执行状态，可在同一事务停止该项绑定的计时。
     *
     * @param planItemId 正式计划项标识
     * @param request 执行层基准版本、目标状态及可选的待停止计时标识
     * @return 封装写入后读回的正式计划项的成功响应
     * @throws BusinessException 路径标识无效、计划项不存在、版本冲突、正在计时或新状态与有效时段不一致时
     */
    @PostMapping("/plan-items/{planItemId}/execution/status")
    public Result<DayPlanItemVO> updatePlanItemExecutionStatus(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody UpdateExecutionStatusDTO request) {

        return Result.success(planItemExecution.updateStatus(recordId(planItemId), request));
    }

    /**
     * @param planItemId 正式计划项标识
     * @param request 执行和任务版本、计时及预览依据
     * @return 正式计划项与任务完成确认结果
     */
    @PostMapping("/plan-items/{planItemId}/execution/complete-with-task")
    public Result<PlanItemTaskCompletionVO> completePlanItemWithTask(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody CompletePlanItemWithTaskDTO request) {

        return Result.success(planItemExecution.completeWithTask(recordId(planItemId), request));
    }

    /**
     * 作废计划项的执行备注。
     *
     * @param planItemId 正式计划项标识
     * @param request 执行层基准版本
     * @return 封装写入后读回的正式计划项的成功响应
     * @throws BusinessException 路径标识无效、计划项或备注不存在，或备注状态、版本不符时
     */
    @PostMapping("/plan-items/{planItemId}/execution/note/void")
    public Result<DayPlanItemVO> voidPlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(planItemExecution.setNoteVoided(recordId(planItemId), request, true));
    }

    /**
     * 恢复计划项已作废的执行备注。
     *
     * @param planItemId 正式计划项标识
     * @param request 执行层基准版本
     * @return 封装写入后读回的正式计划项的成功响应
     * @throws BusinessException 路径标识无效、计划项或备注不存在，或备注状态、版本不符时
     */
    @PostMapping("/plan-items/{planItemId}/execution/note/restore")
    public Result<DayPlanItemVO> restorePlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(planItemExecution.setNoteVoided(recordId(planItemId), request, false));
    }

    /**
     * 以服务端时刻开始计划项计时，可同时停止绑定的旧计时。
     *
     * @param planItemId 正式计划项标识
     * @param request 执行层基准版本、恢复执行确认及可选的待停止计时标识
     * @return 封装新开始的执行时段的成功响应
     * @throws BusinessException 路径标识无效、计划项不存在、日期或状态不允许计时、版本冲突或计时绑定不匹配时
     */
    @PostMapping("/plan-items/{planItemId}/timer")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startPlanItemTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody StartPlanItemTimerDTO request) {

        return Result.success(execution.startPlanItemTimer(recordId(planItemId), request));
    }

    /**
     * 以服务端时刻开始活动计时，可同时停止绑定的旧计时。
     *
     * @param activityId 计划外活动标识
     * @param request 活动基准版本及可选的待停止计时标识
     * @return 封装新开始的执行时段的成功响应
     * @throws BusinessException 路径标识无效、活动不存在或已作废、日期不允许计时或计时绑定不匹配时
     */
    @PostMapping("/unplanned-activities/{unplannedActivityId}/timer")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startUnplannedActivityTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody StartUnplannedActivityTimerDTO request) {

        return Result.success(execution.startActivityTimer(recordId(activityId), request));
    }

    /**
     * 停止当前计时，使用服务端时间或提交的结束时刻。
     *
     * @param segmentId 执行时段标识
     * @param request 时段基准版本和可选的修正结束时刻
     * @return 封装已结束的执行时段的成功响应
     * @throws BusinessException 路径标识无效、计时已变化、版本不符或结束时刻无效时
     */
    @PostMapping("/execution-segments/{segmentId}/stop")
    public Result<ExecutionSegmentVO> stopTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Valid @RequestBody StopTimerDTO request) {

        return Result.success(execution.stopTimer(recordId(segmentId), request));
    }

    /**
     * 为计划项补录已结束的执行时段，可在同一事务更新执行状态。
     *
     * @param planItemId 正式计划项标识
     * @param request 执行层基准版本、起止时刻和可选的状态更新
     * @return 封装补录的执行时段的成功响应
     * @throws BusinessException 路径标识无效、计划项不存在、版本冲突或时段无效、重叠时
     */
    @PostMapping("/plan-items/{planItemId}/execution-segments")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createPlanItemExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody CreatePlanItemSegmentDTO request) {

        return Result.success(execution.createPlanItemSegment(recordId(planItemId), request));
    }

    /**
     * 为计划外活动补录已结束的执行时段。
     *
     * @param activityId 计划外活动标识
     * @param request 活动基准版本和补录的起止时刻
     * @return 封装补录的执行时段的成功响应
     * @throws BusinessException 路径标识无效、活动不存在或已作废、版本冲突或时段无效、重叠时
     */
    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-segments")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createUnplannedActivityExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody CreateUnplannedActivitySegmentDTO request) {

        return Result.success(execution.createActivitySegment(recordId(activityId), request));
    }

    /**
     * 修正有效且已结束的时段，重新校验起止时刻与重叠情况。
     *
     * @param segmentId 执行时段标识
     * @param request 时段基准版本和修正后的起止时刻
     * @return 封装修正后的执行时段的成功响应
     * @throws BusinessException 路径标识无效、时段不存在、已作废或仍在计时，版本冲突或新时段无效、重叠时
     */
    @PatchMapping("/execution-segments/{segmentId}")
    public Result<ExecutionSegmentVO> updateExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Valid @RequestBody UpdateExecutionSegmentDTO request) {

        return Result.success(execution.updateSegment(recordId(segmentId), request));
    }

    /**
     * 单独作废已结束的执行时段，并将其从统计和冲突检查中排除。
     *
     * @param segmentId 执行时段标识
     * @param request 时段基准版本
     * @return 封装变更作废状态后的执行时段的成功响应
     * @throws BusinessException 路径标识无效、时段状态或版本不符、归属活动已作废或恢复的时段有重叠时
     */
    @PostMapping("/execution-segments/{segmentId}/void")
    public Result<ExecutionSegmentVO> voidExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setSegmentVoided(recordId(segmentId), request, true));
    }

    /**
     * 恢复已作废的执行时段，重新校验重叠及归属活动状态。
     *
     * @param segmentId 执行时段标识
     * @param request 时段基准版本
     * @return 封装变更作废状态后的执行时段的成功响应
     * @throws BusinessException 路径标识无效、时段状态或版本不符、归属活动已作废或恢复的时段有重叠时
     */
    @PostMapping("/execution-segments/{segmentId}/restore")
    public Result<ExecutionSegmentVO> restoreExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setSegmentVoided(recordId(segmentId), request, false));
    }

    /**
     * 添加快捷反馈，并按确认时的版本替换互斥反馈。
     *
     * @param planItemId 计划项标识
     * @param request 反馈内容及替换依据
     * @return 新建的快捷反馈
     */
    @PostMapping("/plan-items/{planItemId}/quick-feedback")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<QuickFeedbackVO> createQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody CreateQuickFeedbackDTO request) {
        return Result.success(execution.createQuickFeedback(recordId(planItemId), request));
    }

    /**
     * 修改反馈的附加信息。
     *
     * @param feedbackId 反馈标识
     * @param request 基准版本及修改字段
     * @return 修改后的快捷反馈
     */
    @PatchMapping("/quick-feedback/{quickFeedbackId}")
    public Result<QuickFeedbackVO> updateQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String feedbackId,
        @Valid @RequestBody UpdateQuickFeedbackDTO request) {
        return Result.success(execution.updateQuickFeedback(recordId(feedbackId), request));
    }

    /**
     * 作废快捷反馈。
     *
     * @param feedbackId 反馈标识
     * @param request 基准版本
     * @return 已作废的快捷反馈
     */
    @PostMapping("/quick-feedback/{quickFeedbackId}/void")
    public Result<QuickFeedbackVO> voidQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String feedbackId,
        @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setQuickFeedbackVoided(recordId(feedbackId), request, true));
    }

    /**
     * 恢复快捷反馈。
     *
     * @param feedbackId 反馈标识
     * @param request 基准版本
     * @return 恢复后的快捷反馈
     */
    @PostMapping("/quick-feedback/{quickFeedbackId}/restore")
    public Result<QuickFeedbackVO> restoreQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String feedbackId,
        @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setQuickFeedbackVoided(recordId(feedbackId), request, false));
    }

    /**
     * 预览计划外活动的永久删除范围、阻断及自由文本匹配。
     *
     * @param activityId 活动标识
     * @return 该活动的当前删除预览
     */
    @PostMapping("/unplanned-activities/{unplannedActivityId}/deletion-preview")
    public Result<UnplannedActivityDeletionPreviewVO> previewUnplannedActivityDeletion(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId) {
        return Result.success(activityDeletion.preview(recordId(activityId)));
    }

    /**
     * 复核预览后永久删除计划外活动。
     *
     * @param activityId 活动标识
     * @param baseVersion 用户确认时读取的活动版本
     * @param basis 预览返回的依据
     * @return 删除或重放成功的响应
     */
    @DeleteMapping("/unplanned-activities/{unplannedActivityId}")
    public Result<Void> deleteUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId) {
        activityDeletion.delete(recordId(activityId));
        return Result.success(null);
    }

    /**
     * 永久删除已结束的执行时段。
     *
     * @param segmentId 执行时段标识
     * @param baseVersion 删除所依据的版本
     * @return 删除成功或合法重放时的成功响应
     * @throws BusinessException 时段不存在、计时仍运行、版本冲突
     */
    @DeleteMapping("/execution-segments/{segmentId}")
    public Result<Void> deleteExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion) {

        execution.deleteSegment(recordId(segmentId), baseVersion);
        return Result.success(null);
    }

    /**
     * 永久删除快捷反馈。
     *
     * @param quickFeedbackId 目标标识
     * @param baseVersion 删除所依据的版本
     * @return 删除成功或合法重放时的成功响应
     * @throws BusinessException 数据不存在、版本冲突
     */
    @DeleteMapping("/quick-feedback/{quickFeedbackId}")
    public Result<Void> deleteQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String quickFeedbackId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion) {

        execution.deleteQuickFeedback(recordId(quickFeedbackId), baseVersion);
        return Result.success(null);
    }

    /**
     * 永久删除执行备注。
     *
     * @param planItemId 目标标识
     * @param baseVersion 删除所依据的版本
     * @return 删除成功或合法重放时的成功响应
     * @throws BusinessException 数据不存在、版本冲突
     */
    @DeleteMapping("/plan-items/{planItemId}/execution/note")
    public Result<Void> deletePlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion) {

        execution.deletePlanItemNote(recordId(planItemId), baseVersion);
        return Result.success(null);
    }

    /**
     * 永久删除执行备注。
     *
     * @param unplannedActivityId 目标标识
     * @param baseVersion 删除所依据的版本
     * @return 删除成功或合法重放时的成功响应
     * @throws BusinessException 数据不存在、版本冲突
     */
    @DeleteMapping("/unplanned-activities/{unplannedActivityId}/note")
    public Result<Void> deleteUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String unplannedActivityId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion) {

        execution.deleteActivityNote(recordId(unplannedActivityId), baseVersion);
        return Result.success(null);
    }

}
