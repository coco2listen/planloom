package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.SchedulabilityVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public interface RepetitionResponseVO {
    public record DueReviewRoundListVO(List<DueReviewRoundVO> items, int total) {
    }

    public record DueReviewRoundVO(String reviewSequenceId, PreviewRefVO task, int round, LocalDate dueDate,
        @JsonInclude(ALWAYS) Long overdueDays, int intervalDays, SchedulabilityVO reviewSchedulable, String topic,
        @JsonInclude(ALWAYS) String lockedScope, @JsonInclude(ALWAYS) String completionCriteria,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<ReviewInvestmentVO> investments) {
    }

    public record LearningCompletionVO(String topic, String content) {
    }

    @JsonPropertyOrder({"round1Days", "round2Days", "round3Days", "round4Days", "round5Days", "version"})
    public record RepetitionSettingsVO(
        @NotNull @Min(0L) Long version,
        @NotNull @Min(1) Integer round1Days,
        @NotNull @Min(1) Integer round2Days,
        @NotNull @Min(1) Integer round3Days,
        @NotNull @Min(1) Integer round4Days,
        @NotNull @Min(1) Integer round5Days) {
    }

    public record ReviewInvestmentVO(LocalDate businessDate, String segmentId, SegmentOwnerType ownerType,
        String ownerId,
        Instant startedAt, Instant endedAt) {
    }

    public record ReviewPassDateVO(LocalDate completionBusinessDate) {
    }

    public record ReviewPlacementVO(LocalDate businessDate, String reviewSequenceId, int round,
        int estimatedRemainingMinutes, int availableMinutes, int shortfallMinutes,
        List<ReviewPlacementChoiceVO> choices) {

        public record ReviewPlacementChoiceVO(Kind kind, int plannedMinutes) {
        }

        public enum Kind {
            FULL,
            DEFER,
            SPLIT
        }
    }

    public record ReviewRoundStateVO(
        int round, int intervalDays, @JsonInclude(ALWAYS) LocalDate dueDate, @JsonInclude(ALWAYS) Long overdueDays,
        @JsonInclude(ALWAYS) LocalDate passBusinessDate, @JsonInclude(ALWAYS) Instant passConfirmedAt,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<ReviewInvestmentVO> investments) {

        public ReviewRoundStateVO withInvestments(List<ReviewInvestmentVO> facts) {
            return new ReviewRoundStateVO(round, intervalDays, dueDate, overdueDays, passBusinessDate, passConfirmedAt,
                facts);
        }
    }

    public record ReviewRoundVO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String reviewSequenceId,
        @Min(1) int round,
        @JsonInclude(JsonInclude.Include.ALWAYS) LocalDate dueDate,
        @NotNull String sourceTaskName,
        String topic,
        @NotNull String lockedScope,
        @NotNull String completionCriteria,
        @JsonInclude(JsonInclude.Include.ALWAYS) Instant passedAt,
        @NotNull List<@Valid RoundPlanItemVO> roundPlanItems,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<ReviewInvestmentVO> investments) {
        public record RoundPlanItemVO(
            @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
            @NotNull @Valid TimeRange timeRange) {
        }
    }

    public record ReviewSequenceVO(
        String reviewSequenceId, ReviewSequenceStatus status, LocalDate baseBusinessDate,
        LearningCompletionVO learningCompletion, List<ReviewRoundStateVO> rounds, @JsonInclude(ALWAYS) Instant voidedAt,
        List<String> allowedActions) {
    }
}
