package com.planloom.repetition.model.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 某一轮复习的新间隔。
 *
 * @author silas
 * @since 2026-11-21
 */
@Builder
@Jacksonized
public record ReviewIntervalDTO(@NotNull @Min(1) @Max(5) Integer round, @NotNull @Min(1) Integer days) {
}
