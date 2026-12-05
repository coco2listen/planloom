package com.planloom.repetition.model.dto;

import jakarta.validation.constraints.Min;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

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
