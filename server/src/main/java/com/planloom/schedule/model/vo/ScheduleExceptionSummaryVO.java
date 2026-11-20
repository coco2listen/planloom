package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;

/**
 * 历史作息例外及其相对周模板的差异摘要。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"businessDate", "changedSlotSummary", "exceptionId"})
public record ScheduleExceptionSummaryVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String exceptionId,
    @NotNull @Valid LocalDate businessDate,
    @NotNull List<String> changedSlotSummary) {
}
