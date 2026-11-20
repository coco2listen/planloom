package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 周模板在指定星期的时段变化。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"after", "before", "weekday"})
public record WeekdayChangeVO(
    @NotNull @Min(1) @Max(7) Integer weekday,
    @NotNull List<@Valid WeekTemplateSlotVO> before,
    @NotNull List<@Valid WeekTemplateSlotVO> after) {
}
