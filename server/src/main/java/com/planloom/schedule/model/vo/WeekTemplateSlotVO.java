package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 周模板时段的作息与活动信息。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({
    "activityName",
    "activityTag",
    "allocatable",
    "crossesMidnight",
    "end",
    "fixedOccupied",
    "start",
    "weekday"
})
public record WeekTemplateSlotVO(
    @NotNull @Min(1) @Max(7) Integer weekday,
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String start,
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String end,
    @NotNull Boolean crossesMidnight,
    @NotNull @Valid ActivityTagRefVO activityTag,
    @JsonInclude(JsonInclude.Include.ALWAYS) String activityName,
    @NotNull Boolean fixedOccupied,
    @NotNull Boolean allocatable) {
}
