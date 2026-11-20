package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;

/**
 * 拟变更业务日期设置影响的作息例外。
 *
 * @author silas
 * @since 2026-11-20
 */
public record AffectedScheduleExceptionVO(
    @NotNull @Valid LocalDate businessDate,
    @NotNull List<@Valid BusinessDayExceptionIssueVO> issues,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String scheduleExceptionId,
    @NotNull Boolean valid) {
}
