package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 按可编辑状态分组的作息例外。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"expired", "upcoming"})
public record ScheduleExceptionsVO(
    @NotNull List<@Valid ScheduleExceptionVO> upcoming,
    @NotNull List<@Valid ScheduleExceptionSummaryVO> expired) {
}
