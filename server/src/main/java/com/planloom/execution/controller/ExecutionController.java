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
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequiredArgsConstructor
public class ExecutionController {
    private final ExecutionService execution;
    private final PlanItemExecutionWriteService planItemExecution;

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/days/{businessDate}/unplanned-activities",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    @ResponseStatus(HttpStatus.CREATED)
    public Result<UnplannedActivityVO> createUnplannedActivity(
            @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody CreateUnplannedActivityDTO request) {
        return Result.success(execution.createUnplannedActivity(date, key, request));
    }

    @RequestMapping(
        method = RequestMethod.PATCH,
        value = "/api/unplanned-activities/{unplannedActivityId}",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<UnplannedActivityVO> updateUnplannedActivity(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdateUnplannedActivityDTO request) {
        return Result.success(execution.updateUnplannedActivity(id(activityId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/unplanned-activities/{unplannedActivityId}/void",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<UnplannedActivityVO> voidUnplannedActivity(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setActivityVoided(id(activityId), key, request, true));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/unplanned-activities/{unplannedActivityId}/restore",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<UnplannedActivityVO> restoreUnplannedActivity(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setActivityVoided(id(activityId), key, request, false));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/unplanned-activities/{unplannedActivityId}/note/void",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<UnplannedActivityVO> voidUnplannedActivityNote(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setActivityNoteVoided(id(activityId), key, request, true));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/unplanned-activities/{unplannedActivityId}/note/restore",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<UnplannedActivityVO> restoreUnplannedActivityNote(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setActivityNoteVoided(id(activityId), key, request, false));
    }

    @RequestMapping(
        method = RequestMethod.PATCH,
        value = "/api/plan-items/{planItemId}/execution",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DayPlanItemVO> updatePlanItemExecution(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdatePlanItemExecutionDTO request) {
        return Result.success(planItemExecution.updateNote(id(planItemId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/plan-items/{planItemId}/execution/status",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DayPlanItemVO> updatePlanItemExecutionStatus(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdateExecutionStatusDTO request) {
        return Result.success(planItemExecution.updateStatus(id(planItemId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/plan-items/{planItemId}/execution/note/void",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DayPlanItemVO> voidPlanItemNote(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(planItemExecution.setNoteVoided(id(planItemId), key, request, true));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/plan-items/{planItemId}/execution/note/restore",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DayPlanItemVO> restorePlanItemNote(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(planItemExecution.setNoteVoided(id(planItemId), key, request, false));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/plan-items/{planItemId}/timer",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startPlanItemTimer(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody StartPlanItemTimerDTO request) {
        return Result.success(execution.startPlanItemTimer(id(planItemId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/unplanned-activities/{unplannedActivityId}/timer",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> startUnplannedActivityTimer(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody StartUnplannedActivityTimerDTO request) {
        return Result.success(execution.startActivityTimer(id(activityId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/execution-segments/{segmentId}/stop",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ExecutionSegmentVO> stopTimer(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody StopTimerDTO request) {
        return Result.success(execution.stopTimer(id(segmentId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/plan-items/{planItemId}/execution-segments",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createPlanItemExecutionSegment(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String planItemId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody CreatePlanItemSegmentDTO request) {
        return Result.success(execution.createPlanItemSegment(id(planItemId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/unplanned-activities/{unplannedActivityId}/execution-segments",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ExecutionSegmentVO> createUnplannedActivityExecutionSegment(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("unplannedActivityId") String activityId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody CreateUnplannedActivitySegmentDTO request) {
        return Result.success(execution.createActivitySegment(id(activityId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.PATCH,
        value = "/api/execution-segments/{segmentId}",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ExecutionSegmentVO> updateExecutionSegment(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdateExecutionSegmentDTO request) {
        return Result.success(execution.updateSegment(id(segmentId), key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/execution-segments/{segmentId}/void",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ExecutionSegmentVO> voidExecutionSegment(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("segmentId") String segmentId,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(execution.setSegmentVoided(id(segmentId), key, request, true));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/execution-segments/{segmentId}/restore",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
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
