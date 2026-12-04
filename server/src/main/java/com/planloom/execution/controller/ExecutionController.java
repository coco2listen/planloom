package com.planloom.execution.controller;

import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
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
import com.planloom.execution.model.enums.ExecutionDeletionTarget;
import com.planloom.execution.model.vo.ExecutionDeletionVO;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionWriteResultVO;
import com.planloom.execution.model.vo.PlanItemTaskCompletionVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.ExecutionWriteOperation;
import com.planloom.execution.service.UnplannedActivityDeletionService;
import com.planloom.execution.model.vo.UnplannedActivityDeletionPreviewVO;
import com.planloom.execution.service.PlanItemExecutionWriteService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.audit.service.AuditService.OPERATION_ID_HEADER;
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
    /** 执行写入回执查询共用的契约说明。 */
    private static final String RESULT_DESCRIPTION = "Web-only receipt lookup. Send the original key, target and body. "
        + "Returns whether the exact request committed without applying or retrying it.";
    /** 计时结果核实的 OpenAPI 说明。 */
    private static final String TIMER_RESULT_DESCRIPTION =
        "Web-only read of a committed request in the current planning space. Send the original key, target and body. "
            + "The request never applies or retries the operation; data is null when no matching key has committed. "
            + "A key bound to another request or channel is rejected. "
            + "A matching receipt whose execution segment has been permanently deleted returns 410 RESOURCE_DELETED.";

    private final ExecutionService execution;
    private final UnplannedActivityDeletionService activityDeletion;
    private final PlanItemExecutionWriteService planItemExecution;

    /**
     * 读取指定执行对象的永久删除事实，按整个操作影响的业务日期定位。
     *
     * @param operationAffectedBusinessDate 删除操作影响的业务日期
     * @param targetType 执行对象类型
     * @param targetId 执行对象标识
     * @return 无内容的删除元数据，无对应证据时包含空数据
     * @throws BusinessException 对象标识超出允许范围时
     */
    @McpTool("get_execution_deletion")
    @Operation(summary = "读取指定执行对象的永久删除事实",
        description = "Read the latest recorded permanent deletion of this exact target in the current planning space "
            + "for a business date affected by the operation. The date may belong to another object in the cascade. "
            + "A null result leaves the request outcome unknown. The result contains no erased content.")
    @GetMapping("/days/{operationAffectedBusinessDate}/execution-deletions")
    public Result<ExecutionDeletionVO> getExecutionDeletion(
        @PathVariable("operationAffectedBusinessDate") @DateTimeFormat(
            iso = DateTimeFormat.ISO.DATE) LocalDate operationAffectedBusinessDate,
        @RequestParam("targetType") ExecutionDeletionTarget targetType,
        @RequestParam("targetId") @Pattern(regexp = "[0-9]{1,19}") String targetId) {

        return Result.success(execution.deletion(operationAffectedBusinessDate, targetType, recordId(targetId)));
    }

    /**
     * 读取作息卡的执行记录，必要时为该卡建立记录。
     *
     * @param date 作息卡的业务日期
     * @param key 幂等键
     * @param request 作息卡的活动标签和时段
     * @return 封装作息卡执行记录的成功响应
     * @throws BusinessException 卡片时段不匹配有效作息
     */
    @Operation(
        summary = "准备作息卡执行记录",
        description = "Returns the activity for the schedule card or creates it without changing the formal plan. "
            + "The card must match an effective non-sleep schedule range on its owner date. "
            + "Existing records can be retrieved after the schedule changes.")
    @PostMapping("/days/{businessDate}/schedule-activities")
    public Result<UnplannedActivityVO> ensureScheduleActivity(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody CreateScheduleActivityDTO request) {

        return Result.success(execution.ensureScheduleActivity(date, key, request));
    }

    /**
     * 在今天或过去的业务日记录活动，并可在同一事务补录执行时段。
     *
     * @param date 目标业务日期
     * @param key 客户端提交的幂等键
     * @param request 活动数据及可选的补录时段
     * @return 封装新增的计划外活动的成功响应
     * @throws BusinessException 日期尚未开放、关联引用无效或时段无效、重叠时
     */
    @Operation(
        summary = "记录计划外活动",
        description = "Today or a past business date. Does not change the formal plan. timeRange is optional "
            + "(ticket 48 Q27). Marking as review requires a linked task.")
    @PostMapping("/days/{businessDate}/unplanned-activities")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<UnplannedActivityVO> createUnplannedActivity(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody CreateUnplannedActivityDTO request) {

        return Result.success(execution.createUnplannedActivity(date, key, request));
    }

    /**
     * 核实记录计划外活动的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实记录计划外活动结果", description = RESULT_DESCRIPTION)
    @PostMapping("/days/{businessDate}/unplanned-activities/result")
    public Result<ExecutionWriteResultVO> readCreateUnplannedActivityResult(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CreateUnplannedActivityDTO request) {

        return Result.success(
            execution.readWriteResult(ExecutionWriteOperation.CREATE_UNPLANNED_ACTIVITY, target, key, request));
    }

    /**
     * 修改计划外活动的名称、标签或备注，按基准版本校验本次修改字段。
     *
     * @param activityId 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本及要更新的字段
     * @return 封装修改后的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动不存在或已作废、版本冲突或提交字段无效时
     */
    @Operation(
        summary = "修改计划外活动（Web）",
        description = "Name, tag, linked task, review marking, note and disposition. Disposition requires a "
            + "linked task; unlinking the task while a valid disposition exists is rejected. "
            + "Reassigning a running activity to a different ordinary task, or removing its review marking "
            + "while it runs, requires all of that task’s direct predecessors to be completed. "
            + "Creating or changing a review association requires an active reference to its source task. "
            + "Schedule-backed activities only accept note changes.")
    @PatchMapping("/unplanned-activities/{unplannedActivityId}")
    public Result<UnplannedActivityVO> updateUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateUnplannedActivityDTO request) {

        return Result.success(execution.updateUnplannedActivity(recordId(activityId), key, request));
    }

    /**
     * 记录活动的本次结果。
     *
     * @param activityId 活动标识
     * @param key 幂等键
     * @param request 本次结果及版本
     * @return 写入后的活动
     */
    @Operation(summary = "记录计划外活动本次结果",
        description = "Stores the result and stops the bound running timer atomically. "
            + "Optionally completes an ordinary linked task with its existing completion preview.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-result")
    public Result<UnplannedActivityVO> recordActivityResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody RecordActivityResultDTO request) {

        return Result.success(execution.recordActivityResult(recordId(activityId), key, request));
    }

    /**
     * 核实记录本次活动结果的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实计划外活动本次结果", description = RESULT_DESCRIPTION)
    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-result/result")
    public Result<ExecutionWriteResultVO> readRecordActivityResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody RecordActivityResultDTO request) {

        return Result.success(execution.readWriteResult(ExecutionWriteOperation.RECORD_ACTIVITY_RESULT,
            recordId(target), key, request));
    }

    /**
     * 核实编辑计划外活动的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实编辑计划外活动结果", description = RESULT_DESCRIPTION)
    @PostMapping("/unplanned-activities/{unplannedActivityId}/result")
    public Result<ExecutionWriteResultVO> readUpdateUnplannedActivityResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdateUnplannedActivityDTO request) {

        return Result.success(execution.readWriteResult(ExecutionWriteOperation.UPDATE_UNPLANNED_ACTIVITY,
            recordId(target), key, request));
    }

    /**
     * 经 MCP 写入关联任务的活动处置意愿。
     *
     * @param activityId 计划外活动标识
     * @param key 幂等键
     * @param request 拟写入的处置意愿
     * @param response 承载原操作回执的 HTTP 响应
     * @return 当前的计划外活动
     * @throws BusinessException 活动失效或未关联任务时
     */
    @Operation(
        summary = "写入计划外活动处置意愿（MCP）",
        description = "MCP only. Requires a linked task. Updates the current disposition and shares the activity "
            + "version with Web.")
    @McpTool(value = "update_unplanned_activity_disposition", mcpOnly = true)
    @PatchMapping("/unplanned-activities/{unplannedActivityId}/disposition")
    public Result<UnplannedActivityVO> updateUnplannedActivityDisposition(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateDispositionDTO request,
        HttpServletResponse response) {

        Receipt<UnplannedActivityVO> receipt =
            execution.updateUnplannedActivityDisposition(recordId(activityId), key, request);
        response.setHeader(OPERATION_ID_HEADER, Long.toString(receipt.operationId()));
        return Result.success(receipt.body());
    }

    /**
     * 作废计划外活动及其有效时段，活动仍在计时时拒绝作废。
     *
     * @param activityId 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本
     * @return 封装变更作废状态后的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动状态或版本不符、仍在计时或恢复的时段有重叠时
     */
    @Operation(
        summary = "作废计划外活动",
        description = "Voids its valid segments with void_source ACTIVITY in the same transaction. Rejected "
            + "while it carries a valid review pass or a running timer.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/void")
    public Result<UnplannedActivityVO> voidUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityVoided(recordId(activityId), key, request, true));
    }

    /**
     * 恢复活动及随它作废的时段，恢复前检查有效执行时段是否重叠。
     *
     * @param activityId 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本
     * @return 封装变更作废状态后的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动状态或版本不符、仍在计时或恢复的时段有重叠时
     */
    @Operation(
        summary = "恢复已作废的计划外活动",
        description = "Restores only ACTIVITY-sourced segments, each re-checked; any overlap fails the whole "
            + "restore and lists every conflicting segment.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/restore")
    public Result<UnplannedActivityVO> restoreUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityVoided(recordId(activityId), key, request, false));
    }

    /**
     * 作废计划外活动的执行备注。
     *
     * @param activityId 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 归属活动的基准版本
     * @return 封装包含最新备注状态的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动无效、备注不存在或备注状态、版本不符时
     */
    @Operation(summary = "作废执行备注", description = "Version of the owner (execution layer or activity).")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/note/void")
    public Result<UnplannedActivityVO> voidUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityNoteVoided(recordId(activityId), key, request, true));
    }

    /**
     * 恢复计划外活动已作废的执行备注。
     *
     * @param activityId 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 归属活动的基准版本
     * @return 封装包含最新备注状态的计划外活动的成功响应
     * @throws BusinessException 路径标识无效、活动无效、备注不存在或备注状态、版本不符时
     */
    @Operation(summary = "撤销作废执行备注", description = "Version of the owner.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/note/restore")
    public Result<UnplannedActivityVO> restoreUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityNoteVoided(recordId(activityId), key, request, false));
    }

    /**
     * 局部修改计划项执行备注和处置意愿，生活计划项只支持修改备注。
     *
     * @param planItemId 正式计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本和待修改字段
     * @return 封装写入后读回的正式计划项的成功响应
     * @throws BusinessException 路径标识无效、计划项不存在、提交字段无效、备注已作废或版本冲突时
     */
    @Operation(
        summary = "修改计划项执行备注与处置意愿（Web）",
        description = "Edit the execution note or disposition. Future dates and LIFE items accept only the note. "
            + "Disposition writes bump the execution layer version and write field_revision(disposition).")
    @PatchMapping("/plan-items/{planItemId}/execution")
    public Result<DayPlanItemVO> updatePlanItemExecution(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdatePlanItemExecutionDTO request) {

        return Result.success(planItemExecution.updateNote(recordId(planItemId), key, request));
    }

    /**
     * 核实编辑计划项执行反馈的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实编辑计划项执行反馈结果", description = RESULT_DESCRIPTION)
    @PostMapping("/plan-items/{planItemId}/execution/result")
    public Result<ExecutionWriteResultVO> readUpdatePlanItemExecutionResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdatePlanItemExecutionDTO request) {

        return Result.success(execution.readWriteResult(ExecutionWriteOperation.UPDATE_PLAN_ITEM_EXECUTION,
            recordId(target), key, request));
    }

    /**
     * 经 MCP 写入正式计划项的处置意愿。
     *
     * @param planItemId 计划项标识
     * @param key 幂等键
     * @param request 拟写入的处置意愿
     * @param response 承载原操作回执的 HTTP 响应
     * @return 当前的正式计划项，重放时若该项已移出则返回空数据
     * @throws BusinessException 新写入时当前计划不含该项、日期未开放或字段不适用时
     */
    @Operation(
        summary = "写入计划项处置意愿（MCP）",
        description = "MCP only; updates a plan item disposition (04 Q8). Updates the current "
            + "disposition and shares the execution layer version with Web. Replay returns the original operation"
            + " receipt and null data if the item was subsequently removed.")
    @McpTool(value = "update_plan_item_disposition", mcpOnly = true)
    @PatchMapping("/plan-items/{planItemId}/disposition")
    public Result<DayPlanItemVO> updatePlanItemDisposition(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateDispositionDTO request,
        HttpServletResponse response) {

        Receipt<DayPlanItemVO> receipt =
            planItemExecution.updateDisposition(recordId(planItemId), key, request);
        response.setHeader(OPERATION_ID_HEADER, Long.toString(receipt.operationId()));
        return Result.success(receipt.body());
    }

    /**
     * 修改计划项执行状态，可在同一事务停止该项绑定的计时。
     *
     * @param planItemId 正式计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本、目标状态及可选的待停止计时标识
     * @return 封装写入后读回的正式计划项的成功响应
     * @throws BusinessException 路径标识无效、计划项不存在、版本冲突、正在计时或新状态与有效时段不一致时
     */
    @Operation(
        summary = "修改计划项执行状态",
        description = "Status is a field of the execution layer and can change on any plan date. "
            + "With a running timer on this item, "
            + "stopRunningSegmentId must name it; stopping uses the server time in the same "
            + "transaction. NOT_STARTED is rejected while valid segments exist. "
            + "A change to IN_PROGRESS for an ordinary task requires all direct predecessors to be completed. "
            + "Moving a plan item to IN_PROGRESS also requires any linked task to still exist in current work,"
            + " including a review item.")
    @PostMapping("/plan-items/{planItemId}/execution/status")
    public Result<DayPlanItemVO> updatePlanItemExecutionStatus(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateExecutionStatusDTO request) {

        return Result.success(planItemExecution.updateStatus(recordId(planItemId), key, request));
    }

    /**
     * 核实更新执行状态的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实更新执行状态结果", description = RESULT_DESCRIPTION)
    @PostMapping("/plan-items/{planItemId}/execution/status/result")
    public Result<ExecutionWriteResultVO> readUpdatePlanItemExecutionStatusResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdateExecutionStatusDTO request) {

        return Result.success(execution.readWriteResult(ExecutionWriteOperation.UPDATE_PLAN_ITEM_EXECUTION_STATUS,
            recordId(target), key, request));
    }

    /**
     * @param planItemId 正式计划项标识
     * @param key 幂等键
     * @param request 执行和任务版本、计时及预览依据
     * @return 正式计划项与任务完成确认结果
     */
    @Operation(
        summary = "标为已完成并同时确认任务完成",
        description = "One transaction: stop the bound timer if needed, set COMPLETED on any plan date, "
            + "confirm the linked task through the task Service (incomplete subtasks are shown by the preview; "
            + "a review sequence starts when the task needs review). Never an internal HTTP call or another module "
            + "Mapper. taskPreviewBasis comes from previewTaskCompletion and is recomputed in the same write "
            + "transaction (409 PREVIEW_OUTDATED on mismatch); the combined action never bypasses it "
            + "(ticket 49 Q3).")
    @PostMapping("/plan-items/{planItemId}/execution/complete-with-task")
    public Result<PlanItemTaskCompletionVO> completePlanItemWithTask(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody CompletePlanItemWithTaskDTO request) {

        return Result.success(planItemExecution.completeWithTask(recordId(planItemId), key, request));
    }

    /**
     * 核实组合完成的原请求。
     *
     * @param target 原请求的计划项标识
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实计划项与任务组合完成结果", description = RESULT_DESCRIPTION)
    @PostMapping("/plan-items/{planItemId}/execution/complete-with-task/result")
    public Result<ExecutionWriteResultVO> readCompletePlanItemWithTaskResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CompletePlanItemWithTaskDTO request) {

        return Result.success(execution.readWriteResult(ExecutionWriteOperation.COMPLETE_PLAN_ITEM_WITH_TASK,
            recordId(target), key, request));
    }

    /**
     * 作废计划项的执行备注。
     *
     * @param planItemId 正式计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本
     * @return 封装写入后读回的正式计划项的成功响应
     * @throws BusinessException 路径标识无效、计划项或备注不存在，或备注状态、版本不符时
     */
    @Operation(summary = "作废执行备注", description = "Version of the owner (execution layer or activity).")
    @PostMapping("/plan-items/{planItemId}/execution/note/void")
    public Result<DayPlanItemVO> voidPlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(planItemExecution.setNoteVoided(recordId(planItemId), key, request, true));
    }

    /**
     * 恢复计划项已作废的执行备注。
     *
     * @param planItemId 正式计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本
     * @return 封装写入后读回的正式计划项的成功响应
     * @throws BusinessException 路径标识无效、计划项或备注不存在，或备注状态、版本不符时
     */
    @Operation(summary = "撤销作废执行备注", description = "Version of the owner.")
    @PostMapping("/plan-items/{planItemId}/execution/note/restore")
    public Result<DayPlanItemVO> restorePlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(planItemExecution.setNoteVoided(recordId(planItemId), key, request, false));
    }

    /**
     * 以服务端时刻开始计划项计时，可同时停止绑定的旧计时。
     *
     * @param planItemId 正式计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本、恢复执行确认及可选的待停止计时标识
     * @return 封装新开始的执行时段的成功响应
     * @throws BusinessException 路径标识无效、计划项不存在、日期或状态不允许计时、版本冲突或计时绑定不匹配时
     */
    @Operation(
        summary = "开始计划项计时",
        description = "Server time on any plan date. The actual start determines the segment business date. "
            + "Optionally pauses the bound running timer (stopRunningSegmentId) at the "
            + "same instant. NOT_STARTED becomes IN_PROGRESS; COMPLETED or INCOMPLETE requires "
            + "resumeExecution true. status takes part in the field conflict check only when it "
            + "changes. All in one transaction. "
            + "Ordinary task items require all direct predecessors to be completed before any timer is stopped. "
            + "Any linked task must still exist in current work, including for review items.")
    @PostMapping("/plan-items/{planItemId}/timer")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startPlanItemTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody StartPlanItemTimerDTO request) {

        return Result.success(execution.startPlanItemTimer(recordId(planItemId), key, request));
    }

    /**
     * 用原请求核实计划项计时开始是否已提交。
     *
     * @return 原操作影响的执行时段或空数据
     */
    @Operation(summary = "核实计划项计时开始结果", description = TIMER_RESULT_DESCRIPTION)
    @PostMapping("/plan-items/{planItemId}/timer/result")
    public Result<ExecutionSegmentVO> readStartPlanItemTimerResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody StartPlanItemTimerDTO request) {

        return Result.success(execution.readStartPlanItemTimerResult(recordId(planItemId), key, request));
    }

    /**
     * 以服务端时刻开始活动计时，可同时停止绑定的旧计时。
     *
     * @param activityId 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本及可选的待停止计时标识
     * @return 封装新开始的执行时段的成功响应
     * @throws BusinessException 路径标识无效、活动不存在或已作废、日期不允许计时或计时绑定不匹配时
     */
    @Operation(
        summary = "开始计划外活动计时",
        description = "Starts the timer for an activity that has no confirmed result. "
            + "An activity linked to an ordinary task requires all direct predecessors "
            + "to be completed before any timer is stopped. Review activities keep their independent rules. "
            + "Any linked task must still exist in current work. Schedule-backed activities can start on any date. "
            + "Their segments use the actual start business date.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/timer")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startUnplannedActivityTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody StartUnplannedActivityTimerDTO request) {

        return Result.success(execution.startActivityTimer(recordId(activityId), key, request));
    }

    /**
     * 用原请求核实计划外活动计时开始是否已提交。
     *
     * @return 原操作影响的执行时段或空数据
     */
    @Operation(summary = "核实计划外活动计时开始结果", description = TIMER_RESULT_DESCRIPTION)
    @PostMapping("/unplanned-activities/{unplannedActivityId}/timer/result")
    public Result<ExecutionSegmentVO> readStartUnplannedActivityTimerResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody StartUnplannedActivityTimerDTO request) {

        return Result.success(execution.readStartActivityTimerResult(recordId(activityId), key, request));
    }

    /**
     * 停止当前计时，使用服务端时间或提交的结束时刻。
     *
     * @param segmentId 执行时段标识
     * @param key 客户端提交的幂等键
     * @param request 时段基准版本和可选的修正结束时刻
     * @return 封装已结束的执行时段的成功响应
     * @throws BusinessException 路径标识无效、计时已变化、版本不符或结束时刻无效时
     */
    @Operation(
        summary = "停止、暂停计时或修正结束时刻",
        description = "Stops the running segment at the server time, or at endedAt (end correction). A true pause flag records an explicit pause. endedAt "
            + "must be after the start and not after now; global overlap is re-checked. The owner "
            + "execution status never changes.")
    @PostMapping("/execution-segments/{segmentId}/stop")
    public Result<ExecutionSegmentVO> stopTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody StopTimerDTO request) {

        return Result.success(execution.stopTimer(recordId(segmentId), key, request));
    }

    /**
     * 用原请求核实计时停止是否已提交。
     *
     * @return 原操作影响的执行时段或空数据
     */
    @Operation(summary = "核实计时停止结果", description = TIMER_RESULT_DESCRIPTION)
    @PostMapping("/execution-segments/{segmentId}/stop/result")
    public Result<ExecutionSegmentVO> readStopTimerResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody StopTimerDTO request) {

        return Result.success(execution.readStopTimerResult(recordId(segmentId), key, request));
    }

    /**
     * 为计划项补录已结束的执行时段，可在同一事务更新执行状态。
     *
     * @param planItemId 正式计划项标识
     * @param key 客户端提交的幂等键
     * @param request 执行层基准版本、起止时刻和可选的状态更新
     * @return 封装补录的执行时段的成功响应
     * @throws BusinessException 路径标识无效、计划项不存在、版本冲突或时段无效、重叠时
     */
    @Operation(
        summary = "为计划项补录执行时段",
        description = "The start must belong to the plan item business date. Overlap is checked in the write "
            + "transaction and guarded by constraints. A NOT_STARTED item becomes IN_PROGRESS in the "
            + "same transaction (ticket 48 Q34); COMPLETED and INCOMPLETE are unchanged.")
    @PostMapping("/plan-items/{planItemId}/execution-segments")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createPlanItemExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody CreatePlanItemSegmentDTO request) {

        return Result.success(execution.createPlanItemSegment(recordId(planItemId), key, request));
    }

    /**
     * 核实补录计划项时段的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实补录计划项时段结果", description = RESULT_DESCRIPTION)
    @PostMapping("/plan-items/{planItemId}/execution-segments/result")
    public Result<ExecutionWriteResultVO> readCreatePlanItemExecutionSegmentResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CreatePlanItemSegmentDTO request) {

        return Result.success(execution.readWriteResult(ExecutionWriteOperation.CREATE_PLAN_ITEM_EXECUTION_SEGMENT,
            recordId(target), key, request));
    }

    /**
     * 为计划外活动补录已结束的执行时段。
     *
     * @param activityId 计划外活动标识
     * @param key 客户端提交的幂等键
     * @param request 活动基准版本和补录的起止时刻
     * @return 封装补录的执行时段的成功响应
     * @throws BusinessException 路径标识无效、活动不存在或已作废、版本冲突或时段无效、重叠时
     */
    @Operation(summary = "为计划外活动补录执行时段", description = "Same rules as plan item backfill, without status changes.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-segments")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createUnplannedActivityExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody CreateUnplannedActivitySegmentDTO request) {

        return Result.success(execution.createActivitySegment(recordId(activityId), key, request));
    }

    /**
     * 核实补录计划外活动时段的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实补录计划外活动时段结果", description = RESULT_DESCRIPTION)
    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-segments/result")
    public Result<ExecutionWriteResultVO> readCreateUnplannedActivityExecutionSegmentResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CreateUnplannedActivitySegmentDTO request) {

        return Result
            .success(execution.readWriteResult(ExecutionWriteOperation.CREATE_UNPLANNED_ACTIVITY_EXECUTION_SEGMENT,
                recordId(target), key, request));
    }

    /**
     * 修正有效且已结束的时段，重新校验起止时刻与重叠情况。
     *
     * @param segmentId 执行时段标识
     * @param key 客户端提交的幂等键
     * @param request 时段基准版本和修正后的起止时刻
     * @return 封装修正后的执行时段的成功响应
     * @throws BusinessException 路径标识无效、时段不存在、已作废或仍在计时，版本冲突或新时段无效、重叠时
     */
    @Operation(
        summary = "修改已结束的执行时段",
        description = "Only ended, valid segments; a running segment is ended through stopTimer.")
    @PatchMapping("/execution-segments/{segmentId}")
    public Result<ExecutionSegmentVO> updateExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateExecutionSegmentDTO request) {

        return Result.success(execution.updateSegment(recordId(segmentId), key, request));
    }

    /**
     * 核实修改执行时段的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实修改执行时段结果", description = RESULT_DESCRIPTION)
    @PostMapping("/execution-segments/{segmentId}/result")
    public Result<ExecutionWriteResultVO> readUpdateExecutionSegmentResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdateExecutionSegmentDTO request) {

        return Result.success(execution.readWriteResult(ExecutionWriteOperation.UPDATE_EXECUTION_SEGMENT,
            recordId(target), key, request));
    }

    /**
     * 单独作废已结束的执行时段，并将其从统计和冲突检查中排除。
     *
     * @param segmentId 执行时段标识
     * @param key 客户端提交的幂等键
     * @param request 时段基准版本
     * @return 封装变更作废状态后的执行时段的成功响应
     * @throws BusinessException 路径标识无效、时段状态或版本不符、归属活动已作废或恢复的时段有重叠时
     */
    @Operation(
        summary = "作废执行时段",
        description = "void_source SELF. Voided segments are excluded from statistics and overlap checks.")
    @PostMapping("/execution-segments/{segmentId}/void")
    public Result<ExecutionSegmentVO> voidExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setSegmentVoided(recordId(segmentId), key, request, true));
    }

    /**
     * 恢复已作废的执行时段，重新校验重叠及归属活动状态。
     *
     * @param segmentId 执行时段标识
     * @param key 客户端提交的幂等键
     * @param request 时段基准版本
     * @return 封装变更作废状态后的执行时段的成功响应
     * @throws BusinessException 路径标识无效、时段状态或版本不符、归属活动已作废或恢复的时段有重叠时
     */
    @Operation(
        summary = "撤销作废执行时段",
        description = "Re-checks overlap. Not allowed while the owner activity is voided. A NOT_STARTED plan "
            + "item becomes IN_PROGRESS in the same transaction (ticket 48 Q34).")
    @PostMapping("/execution-segments/{segmentId}/restore")
    public Result<ExecutionSegmentVO> restoreExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setSegmentVoided(recordId(segmentId), key, request, false));
    }

    /**
     * 添加快捷反馈，并按确认时的版本替换互斥反馈。
     *
     * @param planItemId 计划项标识
     * @param key 幂等键
     * @param request 反馈内容及替换依据
     * @return 新建的快捷反馈
     */
    @Operation(summary = "添加快捷反馈")
    @PostMapping("/plan-items/{planItemId}/quick-feedback")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<QuickFeedbackVO> createQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody CreateQuickFeedbackDTO request) {
        return Result.success(execution.createQuickFeedback(recordId(planItemId), key, request));
    }

    /**
     * 核实添加快捷反馈的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实添加快捷反馈结果", description = RESULT_DESCRIPTION)
    @PostMapping("/plan-items/{planItemId}/quick-feedback/result")
    public Result<ExecutionWriteResultVO> readCreateQuickFeedbackResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CreateQuickFeedbackDTO request) {

        return Result.success(
            execution.readWriteResult(ExecutionWriteOperation.CREATE_QUICK_FEEDBACK, recordId(target), key, request));
    }

    /**
     * 修改反馈的附加信息。
     *
     * @param feedbackId 反馈标识
     * @param key 幂等键
     * @param request 基准版本及修改字段
     * @return 修改后的快捷反馈
     */
    @Operation(summary = "修改快捷反馈附加信息")
    @PatchMapping("/quick-feedback/{quickFeedbackId}")
    public Result<QuickFeedbackVO> updateQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String feedbackId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateQuickFeedbackDTO request) {
        return Result.success(execution.updateQuickFeedback(recordId(feedbackId), key, request));
    }

    /**
     * 核实修改快捷反馈的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实修改快捷反馈结果", description = RESULT_DESCRIPTION)
    @PostMapping("/quick-feedback/{quickFeedbackId}/result")
    public Result<ExecutionWriteResultVO> readUpdateQuickFeedbackResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdateQuickFeedbackDTO request) {

        return Result.success(
            execution.readWriteResult(ExecutionWriteOperation.UPDATE_QUICK_FEEDBACK, recordId(target), key, request));
    }

    /**
     * 作废快捷反馈。
     *
     * @param feedbackId 反馈标识
     * @param key 幂等键
     * @param request 基准版本
     * @return 已作废的快捷反馈
     */
    @Operation(summary = "作废快捷反馈")
    @PostMapping("/quick-feedback/{quickFeedbackId}/void")
    public Result<QuickFeedbackVO> voidQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String feedbackId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setQuickFeedbackVoided(recordId(feedbackId), key, request, true));
    }

    /**
     * 核实作废快捷反馈的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实作废快捷反馈结果", description = RESULT_DESCRIPTION)
    @PostMapping("/quick-feedback/{quickFeedbackId}/void/result")
    public Result<ExecutionWriteResultVO> readVoidQuickFeedbackResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(
            execution.readWriteResult(ExecutionWriteOperation.VOID_QUICK_FEEDBACK, recordId(target), key, request));
    }

    /**
     * 恢复快捷反馈。
     *
     * @param feedbackId 反馈标识
     * @param key 幂等键
     * @param request 基准版本
     * @return 恢复后的快捷反馈
     */
    @Operation(summary = "恢复快捷反馈")
    @PostMapping("/quick-feedback/{quickFeedbackId}/restore")
    public Result<QuickFeedbackVO> restoreQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String feedbackId,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setQuickFeedbackVoided(recordId(feedbackId), key, request, false));
    }

    /**
     * 核实恢复快捷反馈的原请求。
     *
     * @param target 原请求的路径参数
     * @param key 原请求的幂等键
     * @param request 原请求体
     * @return 原请求是否已经提交
     */
    @Operation(summary = "核实恢复快捷反馈结果", description = RESULT_DESCRIPTION)
    @PostMapping("/quick-feedback/{quickFeedbackId}/restore/result")
    public Result<ExecutionWriteResultVO> readRestoreQuickFeedbackResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String target,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(
            execution.readWriteResult(ExecutionWriteOperation.RESTORE_QUICK_FEEDBACK, recordId(target), key, request));
    }

    /**
     * 预览计划外活动的永久删除范围、阻断及自由文本匹配。
     *
     * @param activityId 活动标识
     * @return 该活动的当前删除预览
     */
    @Operation(summary = "预览永久删除计划外活动",
        description = "Web-only preview without side effects: deletion scope, blockers, related records and free-text residue matches (schema.md 4.8).")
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
     * @param key 幂等键
     * @return 删除或重放成功的响应
     */
    @Operation(summary = "永久删除计划外活动",
        description = "Only a voided activity without a valid review pass. Deletes its segments (with attribution), "
            + "dispositions (including cleared) and revoked review pass rows in one transaction, and recomputes "
            + "the preview basis in the write transaction (409 PREVIEW_OUTDATED on mismatch, ticket 49 Q3). "
            + "A replay with the same Idempotency-Key returns the original 200.")
    @DeleteMapping("/unplanned-activities/{unplannedActivityId}")
    public Result<Void> deleteUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion,
        @NotNull @Size(min = 1, max = 512) @RequestParam("previewBasis") String basis,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key) {
        activityDeletion.delete(recordId(activityId), baseVersion, basis, key);
        return Result.success(null);
    }

    /**
     * 永久删除已结束的执行时段。
     *
     * @param segmentId 执行时段标识
     * @param baseVersion 删除所依据的版本
     * @param key 客户端提交的幂等键
     * @return 删除成功或合法重放时的成功响应
     * @throws BusinessException 时段不存在、计时仍运行、版本冲突或幂等键已用
     */
    @Operation(summary = "永久删除执行时段",
        description = "Deletes the segment, its goal attribution rows and field revisions, and writes a content-free "
            + "deletion record. A replay with the same Idempotency-Key returns the original 200 (ticket 48 Q31).")
    @DeleteMapping("/execution-segments/{segmentId}")
    public Result<Void> deleteExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key) {

        execution.deleteSegment(recordId(segmentId), key, baseVersion);
        return Result.success(null);
    }

    /**
     * 永久删除快捷反馈。
     *
     * @param quickFeedbackId 目标标识
     * @param baseVersion 删除所依据的版本
     * @param key 客户端提交的幂等键
     * @return 删除成功或合法重放时的成功响应
     * @throws BusinessException 数据不存在、版本冲突或幂等键已用
     */
    @Operation(summary = "永久删除快捷反馈",
        description = "Content-free deletion record; replay returns the original 200.")
    @DeleteMapping("/quick-feedback/{quickFeedbackId}")
    public Result<Void> deleteQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("quickFeedbackId") String quickFeedbackId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key) {

        execution.deleteQuickFeedback(recordId(quickFeedbackId), key, baseVersion);
        return Result.success(null);
    }

    /**
     * 永久删除执行备注。
     *
     * @param planItemId 目标标识
     * @param baseVersion 删除所依据的版本
     * @param key 客户端提交的幂等键
     * @return 删除成功或合法重放时的成功响应
     * @throws BusinessException 数据不存在、版本冲突或幂等键已用
     */
    @Operation(summary = "永久删除执行备注",
        description = "Field-level permanent deletion: clears the note and its revisions and writes deletion_record(field_name = "
            + "note). 404 when there is no note. Replay returns the original 200.")
    @DeleteMapping("/plan-items/{planItemId}/execution/note")
    public Result<Void> deletePlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key) {

        execution.deletePlanItemNote(recordId(planItemId), key, baseVersion);
        return Result.success(null);
    }

    /**
     * 永久删除执行备注。
     *
     * @param unplannedActivityId 目标标识
     * @param baseVersion 删除所依据的版本
     * @param key 客户端提交的幂等键
     * @return 删除成功或合法重放时的成功响应
     * @throws BusinessException 数据不存在、版本冲突或幂等键已用
     */
    @Operation(summary = "永久删除执行备注",
        description = "Field-level permanent deletion: clears the note and its revisions and writes deletion_record(field_name = "
            + "note). 404 when there is no note. Replay returns the original 200.")
    @DeleteMapping("/unplanned-activities/{unplannedActivityId}/note")
    public Result<Void> deleteUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String unplannedActivityId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key) {

        execution.deleteActivityNote(recordId(unplannedActivityId), key, baseVersion);
        return Result.success(null);
    }

}
