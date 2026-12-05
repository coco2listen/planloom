package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record BusinessDaySettingsVO(
    @NotNull @Valid BusinessDayConfigVO configuration,
    @NotNull @Valid BusinessDayIntervalVO currentBusinessDay,
    @NotNull @Valid BusinessDayIntervalVO nextBusinessDay) {
}
