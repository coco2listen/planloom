package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.BusinessDayChangeDelayReason;
import com.planloom.settings.model.enums.BusinessDayFixingKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;

/**
 * 业务日期设置变更的延后原因及固定日期。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BusinessDayChangeDelayVO(
    List<BusinessDayFixingKind> fixedBy,
    @Valid LocalDate lastFixedDate,
    @NotNull @Valid BusinessDayChangeDelayReason reason) {
}
