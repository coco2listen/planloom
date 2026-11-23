package com.planloom.settings.model.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 拟定的业务时区、日界及编辑所依据的配置版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateBusinessDaySettingsDTO(
    @NotNull @PositiveOrZero @Max(9_007_199_254_740_991L) Long baseVersion,
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String boundaryTime,
    @NotNull @Size(min = 1) String zoneId) {
}
