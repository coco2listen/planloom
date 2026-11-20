package com.planloom.settings.model.vo;

import jakarta.validation.constraints.NotNull;

/**
 * 业务时区的标识、显示名称与当前偏移。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TimeZoneVO(
    @NotNull String displayName,
    @NotNull Integer offsetMinutes,
    @NotNull String zoneId) {
}
