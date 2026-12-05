package com.planloom.common.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record TimeRangeDTO(
    @NotNull @Valid LocalDateTimeDTO end,
    @NotNull @Valid LocalDateTimeDTO start) {
}
