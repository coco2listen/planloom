package com.planloom.dayplan.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 正式计划的发布时间及计划项概要。
 *
 * @author silas
 * @since 2026-11-20
 */
public record FormalPlanSummaryVO(
    @NotNull @Valid LocalDate businessDate,
    @NotNull @Min(0) Integer itemCount,
    @NotNull @Min(0) Integer lifeItemCount,
    @NotNull @Valid OffsetDateTime publishedAt) {
}
