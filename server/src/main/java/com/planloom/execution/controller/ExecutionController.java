package com.planloom.execution.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.execution.model.dto.CreatePlanItemSegmentDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivitySegmentDTO;
import com.planloom.execution.model.dto.StartPlanItemTimerDTO;
import com.planloom.execution.model.dto.StartUnplannedActivityTimerDTO;
import com.planloom.execution.model.dto.StopTimerDTO;
import com.planloom.execution.model.dto.UpdateExecutionSegmentDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.UpdateUnplannedActivityDTO;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.PlanItemExecutionWriteService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ExecutionController {
    private final ExecutionService execution;
    private final PlanItemExecutionWriteService planItemExecution;

    @Operation(
        summary = "记录计划外活动",
        description = "Today or a past business date. Does not change the formal plan. timeRange is optional "
            + "(ticket 48 Q27). Marking as review requires a linked task.")
    @PostMapping("/days/{businessDate}/unplanned-activities")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<UnplannedActivityVO> createUnplannedActivity(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreateUnplannedActivityDTO request) {

        return Result.success(execution.createUnplannedActivity(date, key, request));
    }

    @Operation(
        summary = "修改计划外活动（Web）",
        description = "Name, tag, linked task, review marking and execution feedback. Disposition requires a "
            + "linked task; unlinking the task while a valid disposition exists is rejected.")
    @PatchMapping("/unplanned-activities/{unplannedActivityId}")
    public Result<UnplannedActivityVO> updateUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateUnplannedActivityDTO request) {

        return Result.success(execution.updateUnplannedActivity(id(activityId), key, request));
    }

    @Operation(
        summary = "作废计划外活动",
        description = "Voids its valid segments with void_source ACTIVITY in the same transaction. Rejected "
            + "while it carries a valid review pass or a running timer.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/void")
    public Result<UnplannedActivityVO> voidUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityVoided(id(activityId), key, request, true));
    }

    @Operation(
        summary = "恢复已作废的计划外活动",
        description = "Restores only ACTIVITY-sourced segments, each re-checked; any overlap fails the whole "
            + "restore and lists every conflicting segment.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/restore")
    public Result<UnplannedActivityVO> restoreUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityVoided(id(activityId), key, request, false));
    }

    @Operation(summary = "作废执行备注", description = "Version of the owner (execution layer or activity).")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/note/void")
    public Result<UnplannedActivityVO> voidUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityNoteVoided(id(activityId), key, request, true));
    }

    @Operation(summary = "撤销作废执行备注", description = "Version of the owner.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/note/restore")
    public Result<UnplannedActivityVO> restoreUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityNoteVoided(id(activityId), key, request, false));
    }

    @Operation(
        summary = "修改计划项执行反馈（Web）",
        description = "Estimated progress, execution position, issue, note and disposition. Future dates accept"
            + " only the note (04 Q25). LIFE items accept only the note. Disposition writes bump the "
            + "execution layer version and write field_revision(disposition) (ticket 48 Q4).")
    @PatchMapping("/plan-items/{planItemId}/execution")
    public Result<DayPlanItemVO> updatePlanItemExecution(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdatePlanItemExecutionDTO request) {

        return Result.success(planItemExecution.updateNote(id(planItemId), key, request));
    }

    @Operation(
        summary = "修改计划项执行状态",
        description = "Status is a field of the execution layer. With a running timer on this item, "
            + "stopRunningSegmentId must name it; stopping uses the server time in the same "
            + "transaction. NOT_STARTED is rejected while valid segments exist.")
    @PostMapping("/plan-items/{planItemId}/execution/status")
    public Result<DayPlanItemVO> updatePlanItemExecutionStatus(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateExecutionStatusDTO request) {

        return Result.success(planItemExecution.updateStatus(id(planItemId), key, request));
    }

    @Operation(summary = "作废执行备注", description = "Version of the owner (execution layer or activity).")
    @PostMapping("/plan-items/{planItemId}/execution/note/void")
    public Result<DayPlanItemVO> voidPlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(planItemExecution.setNoteVoided(id(planItemId), key, request, true));
    }

    @Operation(summary = "撤销作废执行备注", description = "Version of the owner.")
    @PostMapping("/plan-items/{planItemId}/execution/note/restore")
    public Result<DayPlanItemVO> restorePlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(planItemExecution.setNoteVoided(id(planItemId), key, request, false));
    }

    @Operation(
        summary = "开始计划项计时",
        description = "Server time. Optionally stops the bound running timer (stopRunningSegmentId) with the "
            + "same instant. NOT_STARTED becomes IN_PROGRESS; COMPLETED or INCOMPLETE requires "
            + "resumeExecution true. status takes part in the field conflict check only when it "
            + "changes. All in one transaction.")
    @PostMapping("/plan-items/{planItemId}/timer")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startPlanItemTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody StartPlanItemTimerDTO request) {

        return Result.success(execution.startPlanItemTimer(id(planItemId), key, request));
    }

    @Operation(
        summary = "开始计划外活动计时",
        description = "Same as startPlanItemTimer without any status change (unplanned activities have no "
            + "execution status).")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/timer")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startUnplannedActivityTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody StartUnplannedActivityTimerDTO request) {

        return Result.success(execution.startActivityTimer(id(activityId), key, request));
    }

    @Operation(
        summary = "停止计时或修正结束时刻",
        description = "Stops the running segment at the server time, or at endedAt (end correction). endedAt "
            + "must be after the start and not after now; global overlap is re-checked. The owner "
            + "execution status never changes.")
    @PostMapping("/execution-segments/{segmentId}/stop")
    public Result<ExecutionSegmentVO> stopTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody StopTimerDTO request) {

        return Result.success(execution.stopTimer(id(segmentId), key, request));
    }

    @Operation(
        summary = "为计划项补录执行时段",
        description = "The start must belong to the plan item business date. Overlap is checked in the write "
            + "transaction and guarded by constraints. A NOT_STARTED item becomes IN_PROGRESS in the "
            + "same transaction (ticket 48 Q34); COMPLETED and INCOMPLETE are unchanged.")
    @PostMapping("/plan-items/{planItemId}/execution-segments")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createPlanItemExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreatePlanItemSegmentDTO request) {

        return Result.success(execution.createPlanItemSegment(id(planItemId), key, request));
    }

    @Operation(summary = "为计划外活动补录执行时段", description = "Same rules as plan item backfill, without status changes.")
    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-segments")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createUnplannedActivityExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreateUnplannedActivitySegmentDTO request) {

        return Result.success(execution.createActivitySegment(id(activityId), key, request));
    }

    @Operation(
        summary = "修改已结束的执行时段",
        description = "Only ended, valid segments; a running segment is ended through stopTimer.")
    @PatchMapping("/execution-segments/{segmentId}")
    public Result<ExecutionSegmentVO> updateExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateExecutionSegmentDTO request) {

        return Result.success(execution.updateSegment(id(segmentId), key, request));
    }

    @Operation(
        summary = "作废执行时段",
        description = "void_source SELF. Voided segments are excluded from statistics and overlap checks.")
    @PostMapping("/execution-segments/{segmentId}/void")
    public Result<ExecutionSegmentVO> voidExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setSegmentVoided(id(segmentId), key, request, true));
    }

    @Operation(
        summary = "撤销作废执行时段",
        description = "Re-checks overlap. Not allowed while the owner activity is voided. A NOT_STARTED plan "
            + "item becomes IN_PROGRESS in the same transaction (ticket 48 Q34).")
    @PostMapping("/execution-segments/{segmentId}/restore")
    public Result<ExecutionSegmentVO> restoreExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setSegmentVoided(id(segmentId), key, request, false));
    }

    private static long id(String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException invalid) {
            String message = "记录标识超出允许范围";
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, message,
                problem -> problem.setFieldErrors(List.of(new FieldError("id", message))));
        }
    }
}
