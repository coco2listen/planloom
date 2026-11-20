package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/**
 * 周模板在指定星期的首次生效日期。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"date", "weekday"})
public record WeekdayDateVO(
    @NotNull @Min(1) @Max(7) Integer weekday,
    @NotNull @Valid LocalDate date) {
}
