package com.planloom.settings.model.vo;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 拟生效的日界与业务时区。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ProposedBusinessDayConfigVO(
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):00$") String boundaryTime,
    @NotNull String zoneDisplayName,
    @NotNull String zoneId) {
}
