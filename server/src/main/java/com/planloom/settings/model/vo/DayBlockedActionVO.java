package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record DayBlockedActionVO(
    @NotNull @Valid DayAction action,
    @NotNull @Valid DayBlockReason reason) {
}
