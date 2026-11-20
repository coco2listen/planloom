package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.BusinessDaySettingsAction;
import com.planloom.settings.model.enums.BusinessDaySettingsBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 业务日期设置受阻的操作及原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BusinessDaySettingsBlockedActionVO(
    @NotNull @Valid BusinessDaySettingsAction action,
    @NotNull @Valid BusinessDaySettingsBlockReason reason) {
}
