package com.planloom.repetition.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 向既有序列追加一轮的版本和间隔。
 *
 * @author silas
 * @since 2026-12-03
 */
@Builder
@Jacksonized
public record AppendReviewRoundDTO(@NotNull @Min(0) Long baseVersion, @NotNull @Min(0) Integer days) {
}
