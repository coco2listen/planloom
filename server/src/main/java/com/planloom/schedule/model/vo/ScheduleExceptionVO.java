package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 作息例外详情及其相对周模板的差异。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"businessDate", "changedSlotSummary", "editable", "effectiveAt", "exceptionId", "slots", "version"})
public record ScheduleExceptionVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String exceptionId,
    @NotNull @Min(0L) Long version,
    @NotNull @Valid LocalDate businessDate,
    @NotNull OffsetDateTime effectiveAt,
    @NotNull List<@Valid EffectiveSlotVO> slots,
    @NotNull List<String> changedSlotSummary,
    @NotNull Boolean editable) {
}
