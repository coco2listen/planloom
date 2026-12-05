package com.planloom.schedule.model.dto;

import com.planloom.schedule.model.enums.ColorKey;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateActivityTagDTO(
    @Valid ColorKey colorKey,
    Boolean includeInPlan,
    @Size(min = 1, max = 200) String name) {
}
