package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayRelation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public record BusinessDayVO(
    @NotNull List<DayAction> allowedActions,
    @NotNull List<@Valid DayBlockedActionVO> blockedActions,
    @NotNull @Valid LocalDate businessDate,
    @NotNull @Valid OffsetDateTime endAt,
    @NotNull Boolean planLayerFrozen,
    @NotNull @Valid DayRelation relation,
    @NotNull Boolean scheduleConfigured,
    @NotNull @Valid OffsetDateTime startAt,
    @NotNull String zoneId) {
}
