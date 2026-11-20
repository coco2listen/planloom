package com.planloom.schedule.model.vo;

import com.planloom.schedule.model.enums.ScheduleAction;
import com.planloom.schedule.model.enums.ScheduleBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 受阻的作息操作及其原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ScheduleBlockedActionVO(
    @NotNull @Valid ScheduleAction action,
    @NotNull @Valid ScheduleBlockReason reason) {
}
