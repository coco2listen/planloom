package com.planloom.repetition.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 基于编辑版本修改未来复习序列的默认间隔。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateRepetitionSettingsDTO(
    @NotNull @Min(0L) Long baseVersion,
    @Min(1) Integer round1Days,
    @Min(1) Integer round2Days,
    @Min(1) Integer round3Days,
    @Min(1) Integer round4Days,
    @Min(1) Integer round5Days) {
}
