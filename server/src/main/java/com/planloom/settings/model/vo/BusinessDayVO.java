package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayRelation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 业务日期区间、状态及可用操作。
 *
 * @author silas
 * @since 2026-11-20
 */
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
