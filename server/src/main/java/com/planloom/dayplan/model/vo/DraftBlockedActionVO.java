package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.DraftAction;
import com.planloom.dayplan.model.enums.DraftBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 草稿被禁止执行的操作及原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftBlockedActionVO(
    @NotNull @Valid DraftAction action,
    @NotNull @Valid DraftBlockReason reason) {
}
