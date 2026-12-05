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
import com.planloom.execution.model.enums.QuickFeedbackKind;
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

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ExecutionController {
    private final ExecutionService execution;
    private final UnplannedActivityDeletionService activityDeletion;
    private final PlanItemExecutionWriteService planItemExecution;

    @PostMapping("/days/{businessDate}/schedule-activities")
    public Result<UnplannedActivityVO> ensureScheduleActivity(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody CreateScheduleActivityDTO request) {

        return Result.success(execution.ensureScheduleActivity(date, request));
    }

    @PostMapping("/days/{businessDate}/unplanned-activities")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<UnplannedActivityVO> createUnplannedActivity(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody CreateUnplannedActivityDTO request) {

        return Result.success(execution.createUnplannedActivity(date, request));
    }

    @PatchMapping("/unplanned-activities/{unplannedActivityId}")
    public Result<UnplannedActivityVO> updateUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody UpdateUnplannedActivityDTO request) {

        return Result.success(execution.updateUnplannedActivity(recordId(activityId), request));
    }

    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-result")
    public Result<UnplannedActivityVO> recordActivityResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody RecordActivityResultDTO request) {

        return Result.success(execution.recordActivityResult(recordId(activityId), request));
    }

    @PatchMapping("/unplanned-activities/{unplannedActivityId}/disposition")
    public Result<UnplannedActivityVO> updateUnplannedActivityDisposition(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody UpdateDispositionDTO request) {

        return Result.success(execution.updateUnplannedActivityDisposition(recordId(activityId), request));
    }

    @PostMapping("/unplanned-activities/{unplannedActivityId}/void")
    public Result<UnplannedActivityVO> voidUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityVoided(recordId(activityId), request, true));
    }

    @PostMapping("/unplanned-activities/{unplannedActivityId}/restore")
    public Result<UnplannedActivityVO> restoreUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setActivityVoided(recordId(activityId), request, false));
    }

    @PostMapping("/unplanned-activities/{unplannedActivityId}/note/void")
    public Result<UnplannedActivityVO> voidUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.clearActivityNote(recordId(activityId)));
    }

    @PatchMapping("/plan-items/{planItemId}/execution")
    public Result<DayPlanItemVO> updatePlanItemExecution(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody UpdatePlanItemExecutionDTO request) {

        return Result.success(planItemExecution.updateNote(recordId(planItemId), request));
    }

    @PatchMapping("/plan-items/{planItemId}/disposition")
    public Result<DayPlanItemVO> updatePlanItemDisposition(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody UpdateDispositionDTO request) {

        return Result.success(planItemExecution.updateDisposition(recordId(planItemId), request));
    }

    @PostMapping("/plan-items/{planItemId}/execution/status")
    public Result<DayPlanItemVO> updatePlanItemExecutionStatus(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody UpdateExecutionStatusDTO request) {

        return Result.success(planItemExecution.updateStatus(recordId(planItemId), request));
    }

    @PostMapping("/plan-items/{planItemId}/execution/complete-with-task")
    public Result<PlanItemTaskCompletionVO> completePlanItemWithTask(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody CompletePlanItemWithTaskDTO request) {

        return Result.success(planItemExecution.completeWithTask(recordId(planItemId), request));
    }

    @PostMapping("/plan-items/{planItemId}/execution/note/void")
    public Result<DayPlanItemVO> voidPlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(planItemExecution.clearNote(recordId(planItemId)));
    }

    @PostMapping("/plan-items/{planItemId}/timer")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startPlanItemTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody StartPlanItemTimerDTO request) {

        return Result.success(execution.startPlanItemTimer(recordId(planItemId), request));
    }

    @PostMapping("/unplanned-activities/{unplannedActivityId}/timer")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startUnplannedActivityTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody StartUnplannedActivityTimerDTO request) {

        return Result.success(execution.startActivityTimer(recordId(activityId), request));
    }

    @PostMapping("/execution-segments/{segmentId}/stop")
    public Result<ExecutionSegmentVO> stopTimer(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Valid @RequestBody StopTimerDTO request) {

        return Result.success(execution.stopTimer(recordId(segmentId), request));
    }

    @PostMapping("/plan-items/{planItemId}/execution-segments")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createPlanItemExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody CreatePlanItemSegmentDTO request) {

        return Result.success(execution.createPlanItemSegment(recordId(planItemId), request));
    }

    @PostMapping("/unplanned-activities/{unplannedActivityId}/execution-segments")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createUnplannedActivityExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody CreateUnplannedActivitySegmentDTO request) {

        return Result.success(execution.createActivitySegment(recordId(activityId), request));
    }

    @PatchMapping("/execution-segments/{segmentId}")
    public Result<ExecutionSegmentVO> updateExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Valid @RequestBody UpdateExecutionSegmentDTO request) {

        return Result.success(execution.updateSegment(recordId(segmentId), request));
    }

    @PostMapping("/execution-segments/{segmentId}/void")
    public Result<ExecutionSegmentVO> voidExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setSegmentVoided(recordId(segmentId), request, true));
    }

    @PostMapping("/execution-segments/{segmentId}/restore")
    public Result<ExecutionSegmentVO> restoreExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.setSegmentVoided(recordId(segmentId), request, false));
    }

    @PostMapping("/plan-items/{planItemId}/quick-feedback")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<QuickFeedbackVO> createQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @Valid @RequestBody CreateQuickFeedbackDTO request) {

        return Result.success(execution.createQuickFeedback(recordId(planItemId), request));
    }

    @PatchMapping("/quick-feedback/{quickFeedbackId}")
    public Result<QuickFeedbackVO> updateQuickFeedback(
        @Pattern(
            regexp = "^[0-9]{1,19}-(TIME_SHORT|TIME_LONG|NOT_NOW)$") @PathVariable("quickFeedbackId") String feedbackId,
        @Valid @RequestBody UpdateQuickFeedbackDTO request) {

        return Result
            .success(execution.updateQuickFeedback(feedbackOwner(feedbackId), feedbackKind(feedbackId), request));
    }

    @PostMapping("/quick-feedback/{quickFeedbackId}/void")
    public Result<QuickFeedbackVO> voidQuickFeedback(
        @Pattern(
            regexp = "^[0-9]{1,19}-(TIME_SHORT|TIME_LONG|NOT_NOW)$") @PathVariable("quickFeedbackId") String feedbackId,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(execution.clearQuickFeedback(feedbackOwner(feedbackId), feedbackKind(feedbackId)));
    }

    @PostMapping("/unplanned-activities/{unplannedActivityId}/deletion-preview")
    public Result<UnplannedActivityDeletionPreviewVO> previewUnplannedActivityDeletion(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId) {

        return Result.success(activityDeletion.preview(recordId(activityId)));
    }

    @DeleteMapping("/unplanned-activities/{unplannedActivityId}")
    public Result<Void> deleteUnplannedActivity(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId) {

        activityDeletion.delete(recordId(activityId));
        return Result.success(null);
    }

    @DeleteMapping("/execution-segments/{segmentId}")
    public Result<Void> deleteExecutionSegment(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion) {

        execution.deleteSegment(recordId(segmentId), baseVersion);
        return Result.success(null);
    }

    @DeleteMapping("/quick-feedback/{quickFeedbackId}")
    public Result<Void> deleteQuickFeedback(
        @Pattern(
            regexp = "^[0-9]{1,19}-(TIME_SHORT|TIME_LONG|NOT_NOW)$") @PathVariable("quickFeedbackId") String quickFeedbackId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion) {

        execution.clearQuickFeedback(feedbackOwner(quickFeedbackId), feedbackKind(quickFeedbackId));
        return Result.success(null);
    }

    @DeleteMapping("/plan-items/{planItemId}/execution/note")
    public Result<Void> deletePlanItemNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion) {

        execution.deletePlanItemNote(recordId(planItemId), baseVersion);
        return Result.success(null);
    }

    @DeleteMapping("/unplanned-activities/{unplannedActivityId}/note")
    public Result<Void> deleteUnplannedActivityNote(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String unplannedActivityId,
        @NotNull @Min(0) @RequestParam("baseVersion") Long baseVersion) {

        execution.deleteActivityNote(recordId(unplannedActivityId), baseVersion);
        return Result.success(null);
    }

    @PostMapping("/unplanned-activities/{unplannedActivityId}/quick-feedback")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<QuickFeedbackVO> createActivityQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @Valid @RequestBody CreateQuickFeedbackDTO request) {

        return Result.success(execution.createActivityQuickFeedback(recordId(activityId), request));
    }

    @PatchMapping("/unplanned-activities/{unplannedActivityId}/quick-feedback/{kind}")
    public Result<QuickFeedbackVO> updateActivityQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @PathVariable("kind") QuickFeedbackKind kind,
        @Valid @RequestBody UpdateQuickFeedbackDTO request) {

        return Result.success(execution.updateActivityQuickFeedback(recordId(activityId), kind, request));
    }

    @DeleteMapping("/unplanned-activities/{unplannedActivityId}/quick-feedback/{kind}")
    public Result<Void> deleteActivityQuickFeedback(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
        @PathVariable("kind") QuickFeedbackKind kind) {

        execution.clearActivityQuickFeedback(recordId(activityId), kind);
        return Result.success(null);
    }

    private static long feedbackOwner(String feedbackId) {
        return recordId(feedbackId.substring(0, feedbackId.indexOf('-')));
    }

    private static QuickFeedbackKind feedbackKind(String feedbackId) {
        return QuickFeedbackKind.valueOf(feedbackId.substring(feedbackId.indexOf('-') + 1));
    }
}
