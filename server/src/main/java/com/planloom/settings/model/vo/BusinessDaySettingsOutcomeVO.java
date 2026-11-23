package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.BusinessDaySettingsOutcome;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/**
 * 保存业务日期设置的结果与生效日期，取消时为被移除配置的生效日期。
 *
 * @author silas
 * @since 2026-11-23
 */
public record BusinessDaySettingsOutcomeVO(
    @NotNull BusinessDaySettingsOutcome outcome,
    @NotNull LocalDate effectiveFromDate) {
}
