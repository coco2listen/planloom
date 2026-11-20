package com.planloom.dayplan.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 正式计划的标识、发布时间和当前版本概要。
 *
 * @author silas
 * @since 2026-11-20
 */
public record FormalPlanSummaryVO(
    @NotNull @Valid LocalDate businessDate,
    @NotNull @Min(0) Integer itemCount,
    @NotNull @Min(0) Integer lifeItemCount,
    @NotNull @Min(0L) Long planVersion,
    @NotNull @Valid OffsetDateTime publishedAt,
    @NotNull @Min(1) Integer versionCount,
    @NotNull @Min(1) Integer versionNo) {
}
