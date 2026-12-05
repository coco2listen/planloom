package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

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
