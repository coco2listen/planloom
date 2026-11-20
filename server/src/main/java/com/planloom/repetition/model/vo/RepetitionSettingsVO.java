package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 新复习序列采用的默认间隔及配置版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"round1Days", "round2Days", "round3Days", "round4Days", "round5Days", "version"})
public record RepetitionSettingsVO(
    @NotNull @Min(0L) Long version,
    @NotNull @Min(1) Integer round1Days,
    @NotNull @Min(1) Integer round2Days,
    @NotNull @Min(1) Integer round3Days,
    @NotNull @Min(1) Integer round4Days,
    @NotNull @Min(1) Integer round5Days) {
}
