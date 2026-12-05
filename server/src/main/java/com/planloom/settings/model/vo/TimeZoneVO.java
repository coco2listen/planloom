package com.planloom.settings.model.vo;

import jakarta.validation.constraints.NotNull;

public record TimeZoneVO(
    @NotNull String displayName,
    @NotNull Integer offsetMinutes,
    @NotNull String zoneId) {
}
