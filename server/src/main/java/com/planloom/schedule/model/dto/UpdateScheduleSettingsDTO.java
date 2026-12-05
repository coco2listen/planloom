package com.planloom.schedule.model.dto;

import jakarta.validation.constraints.Min;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateScheduleSettingsDTO(
    @Min(1) Integer focusMinutes,
    Boolean researchAdviceEnabled,
    @Min(0) Integer restMinutes) {
}
