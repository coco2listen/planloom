package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;

@JsonPropertyOrder({"businessDate", "changedSlotSummary", "editable", "exceptionId", "slots"})
public record ScheduleExceptionVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String exceptionId,
    @NotNull @Valid LocalDate businessDate,
    @NotNull List<@Valid EffectiveSlotVO> slots,
    @NotNull List<String> changedSlotSummary,
    @NotNull Boolean editable) {
}
