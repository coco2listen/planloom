package com.planloom.execution.model.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.execution.model.enums.ExecutionEnums.ActivityExecutionResult;
import com.planloom.execution.model.enums.ExecutionEnums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus;
import com.planloom.execution.model.enums.ExecutionEnums.QuickFeedbackKind;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ReviewRefDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

public interface ExecutionRequestDTO {

    @Builder
    @Jacksonized
    public record CompletePlanItemWithTaskDTO(
        @NotNull @Min(0L) Long baseVersion,
        @NotNull @Min(0L) Long taskBaseVersion,
        @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
    }

    @Builder
    @Jacksonized
    public record CreatePlanItemSegmentDTO(
        @NotNull @Min(0L) Long baseVersion,
        @NotNull @Valid TimeRangeDTO timeRange) {
    }

    @Builder
    @Jacksonized
    public record CreateQuickFeedbackDTO(@NotNull QuickFeedbackKind kind, @Min(1) Integer reasonableMinutes,
        LocalDate reconsiderDate, @Valid QuickFeedbackReplacementDTO replaces) {

        public record QuickFeedbackReplacementDTO(
            @NotNull @Pattern(regexp = "^[0-9]{1,19}-(TIME_SHORT|TIME_LONG|NOT_NOW)$") String quickFeedbackId,
            @NotNull @Min(0) Long baseVersion) {
        }
    }

    public record CreateScheduleActivityDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        @NotNull @Valid RangeDTO timeRange) {

        public record RangeDTO(@NotNull OffsetDateTime startAt, @NotNull OffsetDateTime endAt) {
        }
    }

    @Builder
    @Jacksonized
    public record CreateUnplannedActivityDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        @NotNull @Size(min = 1, max = 200) String name,
        @Size(max = 4000) String note,
        @Valid ReviewRefDTO review,
        @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
        @Valid TimeRangeDTO timeRange) {
    }

    @Builder
    @Jacksonized
    public record CreateUnplannedActivitySegmentDTO(
        @NotNull @Valid TimeRangeDTO timeRange) {
    }

    @Builder
    @Jacksonized
    public record DispositionDTO(
        @NotNull @Valid DispositionKind kind,
        JsonNullable<@Valid LocalDate> notBeforeDate) {
        public DispositionDTO {
            notBeforeDate = notBeforeDate == null ? JsonNullable.undefined() : notBeforeDate;
        }

        @AssertTrue(message = "不早于日期仅适用于延期")
        @JsonIgnore
        public boolean isNotBeforeDateApplicable() {
            return notBeforeDate.orElse(null) == null || kind == DispositionKind.DEFER;
        }
    }

    @Builder
    @Jacksonized
    public record RecordActivityResultDTO(
        @NotNull @Min(0) Long baseVersion,
        @NotNull ActivityExecutionResult result,
        @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId,
        @Valid VersionedActionDTO taskCompletion) {
    }

    @Builder
    @Jacksonized
    public record StartPlanItemTimerDTO(
        @NotNull @Min(0L) Long baseVersion,
        Boolean resumeExecution,
        @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
    }

    @Builder
    @Jacksonized
    public record StartUnplannedActivityTimerDTO(
        @NotNull @Min(0L) Long baseVersion,
        @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
    }

    @Builder
    @Jacksonized
    public record StopTimerDTO(
        @NotNull @Min(0L) Long baseVersion,
        @Valid LocalDateTimeDTO endedAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean pause) {
    }

    @Builder
    @Jacksonized
    public record UpdateDispositionDTO(
        @Min(0L) Long baseVersion,
        JsonNullable<@Valid DispositionDTO> disposition) {
        @AssertTrue(message = "必须提交处置意愿字段")
        @JsonIgnore
        public boolean isDispositionPresent() {
            return disposition != null && disposition.isPresent();
        }
    }

    @Builder
    @Jacksonized
    public record UpdateExecutionSegmentDTO(
        @NotNull @Min(0L) Long baseVersion,
        @NotNull @Valid TimeRangeDTO timeRange) {
    }

    @Builder
    @Jacksonized
    public record UpdateExecutionStatusDTO(
        @NotNull @Min(0L) Long baseVersion,
        @NotNull @Valid ExecutionStatus status,
        @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
    }

    @Builder
    @Jacksonized
    public record UpdatePlanItemExecutionDTO(
        @Min(0L) Long baseVersion,
        JsonNullable<@Valid DispositionDTO> disposition,
        JsonNullable<@Size(max = 4000) String> note) {
        public UpdatePlanItemExecutionDTO {
            disposition = disposition == null ? JsonNullable.undefined() : disposition;
            note = note == null ? JsonNullable.undefined() : note;
        }
    }

    @Builder
    @Jacksonized
    public record UpdateQuickFeedbackDTO(@NotNull @Min(0) Long baseVersion,
        JsonNullable<@Min(1) Integer> reasonableMinutes, JsonNullable<LocalDate> reconsiderDate) {
        public UpdateQuickFeedbackDTO {
            reasonableMinutes = reasonableMinutes == null ? JsonNullable.undefined() : reasonableMinutes;
            reconsiderDate = reconsiderDate == null ? JsonNullable.undefined() : reconsiderDate;
        }
    }

    @Builder
    @Jacksonized
    public record UpdateUnplannedActivityDTO(
        @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        @Min(0L) Long baseVersion,
        JsonNullable<@Valid DispositionDTO> disposition,
        @Size(min = 1, max = 200) String name,
        JsonNullable<@Size(max = 4000) String> note,
        JsonNullable<@Valid ReviewRefDTO> review,
        JsonNullable<@Pattern(regexp = "^[0-9]{1,19}$") String> taskId) {
        public UpdateUnplannedActivityDTO {
            disposition = disposition == null ? JsonNullable.undefined() : disposition;
            note = note == null ? JsonNullable.undefined() : note;
            review = review == null ? JsonNullable.undefined() : review;
            taskId = taskId == null ? JsonNullable.undefined() : taskId;
        }
    }
}
