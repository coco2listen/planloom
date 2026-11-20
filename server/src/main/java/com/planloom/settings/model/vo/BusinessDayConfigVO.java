package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;

/**
 * 已保存的日界、业务时区与起始生效日期。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BusinessDayConfigVO(
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String boundaryTime,
    @NotNull @Valid LocalDate effectiveFromDate,
    @NotNull String zoneDisplayName,
    @NotNull String zoneId) {
}
