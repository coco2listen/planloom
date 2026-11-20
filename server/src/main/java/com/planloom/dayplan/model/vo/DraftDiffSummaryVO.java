package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 相对于最新 AI 更新前的草稿修订的差异统计。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftDiffSummaryVO(
    @NotNull @Min(0) Integer added,
    @NotNull @Min(0) Integer fieldChanged,
    @NotNull @Min(0) Integer moved,
    @NotNull @Min(0) Integer removed) {
}
