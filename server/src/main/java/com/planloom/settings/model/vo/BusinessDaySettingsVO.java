package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.BusinessDaySettingsAction;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 当前生效和最近保存的业务日期设置及可执行操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BusinessDaySettingsVO(
    @NotNull List<BusinessDaySettingsAction> allowedActions,
    @NotNull List<Void> blockedActions,
    @NotNull @Valid BusinessDayConfigVO current,
    @NotNull @Valid BusinessDayIntervalVO currentBusinessDay,
    @NotNull @Valid BusinessDayConfigVO lastSaved,
    @NotNull @Valid BusinessDayIntervalVO nextBusinessDay,
    long version) {
}
