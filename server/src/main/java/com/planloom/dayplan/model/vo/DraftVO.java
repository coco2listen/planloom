package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.DraftAction;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;

/**
 * 审核草稿所需的计划项、差异、排程冲突和操作权限聚合数据。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftVO(
    @Valid AiRationaleVO aiRationale,
    @NotNull List<DraftAction> allowedActions,
    @NotNull List<@Valid DraftBlockedActionVO> blockedActions,
    @NotNull @Valid LocalDate businessDate,
    @Valid DraftDiffSummaryVO diffSummary,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String draftId,
    @NotNull @Min(0L) Long draftVersion,
    @NotNull Boolean expired,
    @NotNull List<@Valid DraftItemVO> items,
    @Valid AiRevisionSummaryVO latestAiRevision,
    List<@Valid DraftItemVO> removedItems,
    @NotNull Boolean scheduleConfigured,
    @NotNull List<@Valid SchedulingConflictVO> schedulingConflicts,
    @NotNull List<@Valid FreeSlotVO> freeSlots) {
}
