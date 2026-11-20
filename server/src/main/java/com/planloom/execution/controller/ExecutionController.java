package com.planloom.execution.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.execution.service.ExecutionService;
import com.planloom.generated.api.ExecutionApi;
import com.planloom.generated.model.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequiredArgsConstructor
public class ExecutionController implements ExecutionApi {
    private final ExecutionService execution;
    private final DayPlanService plans;

    @Override
    public ResponseEntity<Result<UnplannedActivityVO>> createUnplannedActivity(
            LocalDate date, String key, CreateUnplannedActivityDTO request) {
        return created(execution.createUnplannedActivity(date, key, request));
    }

    @Override
    public ResponseEntity<Result<UnplannedActivityVO>> updateUnplannedActivity(
            String activityId, String key, UpdateUnplannedActivityDTO request) {
        return ok(execution.updateUnplannedActivity(id(activityId), key, request));
    }

    @Override
    public ResponseEntity<Result<UnplannedActivityVO>> voidUnplannedActivity(
            String activityId, String key, VersionedActionDTO request) {
        return ok(execution.setActivityVoided(id(activityId), key, request, true));
    }

    @Override
    public ResponseEntity<Result<UnplannedActivityVO>> restoreUnplannedActivity(
            String activityId, String key, VersionedActionDTO request) {
        return ok(execution.setActivityVoided(id(activityId), key, request, false));
    }

    @Override
    public ResponseEntity<Result<UnplannedActivityVO>> voidUnplannedActivityNote(
            String activityId, String key, VersionedActionDTO request) {
        return ok(execution.setActivityNoteVoided(id(activityId), key, request, true));
    }

    @Override
    public ResponseEntity<Result<UnplannedActivityVO>> restoreUnplannedActivityNote(
            String activityId, String key, VersionedActionDTO request) {
        return ok(execution.setActivityNoteVoided(id(activityId), key, request, false));
    }

    @Override
    @Transactional
    public ResponseEntity<Result<DayPlanItemVO>> updatePlanItemExecution(
            String planItemId, String key, UpdatePlanItemExecutionDTO request) {
        long id = id(planItemId);
        execution.updatePlanItemExecution(id, key, request);
        return ok(plans.item(id));
    }

    @Override
    @Transactional
    public ResponseEntity<Result<DayPlanItemVO>> updatePlanItemExecutionStatus(
            String planItemId, String key, UpdateExecutionStatusDTO request) {
        long id = id(planItemId);
        execution.updatePlanItemStatus(id, key, request);
        return ok(plans.item(id));
    }

    @Override
    @Transactional
    public ResponseEntity<Result<DayPlanItemVO>> voidPlanItemNote(
            String planItemId, String key, VersionedActionDTO request) {
        long id = id(planItemId);
        execution.setPlanItemNoteVoided(id, key, request, true);
        return ok(plans.item(id));
    }

    @Override
    @Transactional
    public ResponseEntity<Result<DayPlanItemVO>> restorePlanItemNote(
            String planItemId, String key, VersionedActionDTO request) {
        long id = id(planItemId);
        execution.setPlanItemNoteVoided(id, key, request, false);
        return ok(plans.item(id));
    }

    @Override
    public ResponseEntity<Result<ExecutionSegmentVO>> startPlanItemTimer(
            String planItemId, String key, StartPlanItemTimerDTO request) {
        return created(execution.startPlanItemTimer(id(planItemId), key, request));
    }

    @Override
    public ResponseEntity<Result<ExecutionSegmentVO>> startUnplannedActivityTimer(
            String activityId, String key, StartUnplannedActivityTimerDTO request) {
        return created(execution.startActivityTimer(id(activityId), key, request));
    }

    @Override
    public ResponseEntity<Result<ExecutionSegmentVO>> stopTimer(
            String segmentId, String key, StopTimerDTO request) {
        return ok(execution.stopTimer(id(segmentId), key, request));
    }

    @Override
    public ResponseEntity<Result<ExecutionSegmentVO>> createPlanItemExecutionSegment(
            String planItemId, String key, CreatePlanItemSegmentDTO request) {
        return created(execution.createPlanItemSegment(id(planItemId), key, request));
    }

    @Override
    public ResponseEntity<Result<ExecutionSegmentVO>> createUnplannedActivityExecutionSegment(
            String activityId, String key, CreateUnplannedActivitySegmentDTO request) {
        return created(execution.createActivitySegment(id(activityId), key, request));
    }

    @Override
    public ResponseEntity<Result<ExecutionSegmentVO>> updateExecutionSegment(
            String segmentId, String key, UpdateExecutionSegmentDTO request) {
        return ok(execution.updateSegment(id(segmentId), key, request));
    }

    @Override
    public ResponseEntity<Result<ExecutionSegmentVO>> voidExecutionSegment(
            String segmentId, String key, VersionedActionDTO request) {
        return ok(execution.setSegmentVoided(id(segmentId), key, request, true));
    }

    @Override
    public ResponseEntity<Result<ExecutionSegmentVO>> restoreExecutionSegment(
            String segmentId, String key, VersionedActionDTO request) {
        return ok(execution.setSegmentVoided(id(segmentId), key, request, false));
    }

    private static <T> ResponseEntity<Result<T>> ok(T value) {
        return ResponseEntity.ok(Result.success(value));
    }

    private static <T> ResponseEntity<Result<T>> created(T value) {
        return ResponseEntity.status(HttpStatus.CREATED).body(Result.success(value));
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
