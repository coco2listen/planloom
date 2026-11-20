package com.planloom.schedule.model.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 周模板中按星期和本地时刻定义的时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record WeekTemplateSlotDTO(
    JsonNullable<@Size(max = 200) String> activityName,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String end,
    @NotNull Boolean fixedOccupied,
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String start,
    @NotNull @Min(1) @Max(7) Integer weekday) {
    public WeekTemplateSlotDTO {
        activityName = activityName == null ? JsonNullable.undefined() : activityName;
    }
}
