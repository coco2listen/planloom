package com.planloom.repetition.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

public interface RepetitionRequestDTO {
    @Builder
    @Jacksonized
    public record AppendReviewRoundDTO(@NotNull @Min(0) Integer days) {
    }

    @Builder
    @Jacksonized
    public record ConfirmReviewPassDTO(
        @NotNull @Valid ReviewPassCarrierDTO carrier,
        @JsonInclude(JsonInclude.Include.NON_NULL) @Valid CarrierExecutionDTO execution,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonSetter(nulls = Nulls.FAIL) List<
            @NotNull @Valid ReviewCoverageDTO> additionalCoverage) {

        @Builder
        @Jacksonized
        public record ReviewCoverageDTO(
            @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String reviewSequenceId,
            @NotNull @Min(1) Integer round) {
        }

        @Builder
        @Jacksonized
        public record CarrierExecutionDTO(
            @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
        }

        @Builder
        @Jacksonized
        public record ReviewPassCarrierDTO(
            @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
            @Pattern(regexp = "^[0-9]{1,19}$") String unplannedActivityId) {
        }
    }

    @Builder
    @Jacksonized
    public record RecordTaskLearningCompletionDTO(@NotNull LocalDate businessDate,
        @Size(max = 200) @Pattern(regexp = "(?Us).*\\S.*") String topic, @NotBlank @Size(max = 4000) String content) {
    }

    @Builder
    @Jacksonized
    public record ReviewIntervalDTO(@NotNull @Min(1) Integer round, @NotNull @Min(0) Integer days) {
    }

    @Builder
    @Jacksonized
    public record ReviewRefDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String reviewSequenceId,
        @NotNull @Min(1) Integer round) {
    }

    @Builder
    @Jacksonized
    public record UpdateRepetitionSettingsDTO(
        @Min(0L) Long baseVersion,
        @Min(1) Integer round1Days,
        @Min(1) Integer round2Days,
        @Min(1) Integer round3Days,
        @Min(1) Integer round4Days,
        @Min(1) Integer round5Days) {
    }

    @Builder
    @Jacksonized
    public record UpdateReviewIntervalsDTO(
        @NotEmpty List<@NotNull @Valid ReviewIntervalDTO> intervals) {
    }
}
