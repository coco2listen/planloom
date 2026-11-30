package com.planloom.execution.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.OffsetDateTime;

/**
 * 标识需记录执行的作息卡。
 *
 * @author silas
 * @since 2026-11-27
 */
public record CreateScheduleActivityDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull @Valid RangeDTO timeRange) {

    /** 作息卡的起止时刻。 */
    public record RangeDTO(@NotNull OffsetDateTime startAt, @NotNull OffsetDateTime endAt) {
    }
}
