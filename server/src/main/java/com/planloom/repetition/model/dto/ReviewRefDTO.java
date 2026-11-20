package com.planloom.repetition.model.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 请求中用于定位复习序列与轮次的引用。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record ReviewRefDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String reviewSequenceId,
    @NotNull @Min(1) @Max(5) Integer round) {
}
