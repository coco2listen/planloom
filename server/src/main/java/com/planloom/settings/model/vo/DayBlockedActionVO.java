package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 业务日期受阻的操作及原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DayBlockedActionVO(
    @NotNull @Valid DayAction action,
    @NotNull @Valid DayBlockReason reason) {
}
