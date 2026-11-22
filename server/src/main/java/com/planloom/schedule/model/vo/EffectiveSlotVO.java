package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.enums.EffectiveScheduleSource;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 有效作息中已解析为实际时刻的时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({
    "activityName",
    "activityTag",
    "continuedFrom",
    "continuesUntil",
    "allocatable",
    "anchoredEnd",
    "anchoredStart",
    "endLocal",
    "fixedOccupied",
    "source",
    "startLocal",
    "timeRange"
})
public record EffectiveSlotVO(
    @NotNull @Valid TimeRange timeRange,
    @NotNull String startLocal,
    @NotNull String endLocal,
    @NotNull Boolean anchoredStart,
    @NotNull Boolean anchoredEnd,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ActivityTagRefVO activityTag,
    @JsonInclude(JsonInclude.Include.ALWAYS) String activityName,
    @NotNull Boolean fixedOccupied,
    @NotNull Boolean allocatable,
    @NotNull EffectiveScheduleSource source,
    @JsonInclude(JsonInclude.Include.ALWAYS) String continuedFrom,
    @JsonInclude(JsonInclude.Include.ALWAYS) String continuesUntil) {
}
