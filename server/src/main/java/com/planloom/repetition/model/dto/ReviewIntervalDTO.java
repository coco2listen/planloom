package com.planloom.repetition.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record ReviewIntervalDTO(@NotNull @Min(1) Integer round, @NotNull @Min(0) Integer days) {
}
