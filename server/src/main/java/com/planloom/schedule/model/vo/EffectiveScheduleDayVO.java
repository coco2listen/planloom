package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.schedule.model.enums.EffectiveScheduleSource;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 业务日期的有效作息、来源与预算。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({
    "budget",
    "businessDate",
    "configured",
    "endAt",
    "exceptionId",
    "slots",
    "source",
    "startAt",
    "templateVersionId"
})
public record EffectiveScheduleDayVO(
    @NotNull @Valid LocalDate businessDate,
    @NotNull @Valid OffsetDateTime startAt,
    @NotNull @Valid OffsetDateTime endAt,
    @NotNull Boolean configured,
    @NotNull @Valid EffectiveScheduleSource source,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Pattern(regexp = "^[0-9]{1,19}$") String templateVersionId,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Pattern(regexp = "^[0-9]{1,19}$") String exceptionId,
    @NotNull List<@Valid EffectiveSlotVO> slots,
    @NotNull @Valid BudgetVO budget) {
}
