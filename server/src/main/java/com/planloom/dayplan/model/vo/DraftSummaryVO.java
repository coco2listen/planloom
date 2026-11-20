package com.planloom.dayplan.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 日计划页显示的当前草稿版本、冲突和最近 AI 修订概要。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftSummaryVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String draftId,
    @NotNull @Min(0L) Long draftVersion,
    @NotNull Boolean expired,
    @NotNull @Min(0) Integer itemCount,
    @Valid AiRevisionSummaryVO latestAiRevision,
    @NotNull @Min(0) Integer unresolvedConflictCount) {
}
