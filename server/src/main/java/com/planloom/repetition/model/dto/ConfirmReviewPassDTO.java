package com.planloom.repetition.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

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
