package com.planloom.settings.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.settings.model.enums.BusinessDaySettingsAction;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 业务日期设置现况、历史及可执行操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BusinessDaySettingsVO(
    @NotNull List<BusinessDaySettingsAction> allowedActions,
    @NotNull List<@Valid BusinessDaySettingsBlockedActionVO> blockedActions,
    @NotNull @Valid BusinessDayConfigVO current,
    @NotNull @Valid BusinessDayIntervalVO currentBusinessDay,
    @NotNull List<@Valid BusinessDayConfigVO> history,
    @NotNull @Valid BusinessDayIntervalVO nextBusinessDay,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid BusinessDayConfigVO scheduled) {
}
