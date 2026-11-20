package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.schedule.model.enums.WeekTemplateVersionState;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

/**
 * 配置历史中的周模板版本摘要。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({
    "effectiveFromDate",
    "exceptionCount",
    "sameAcrossWeek",
    "slotCountsByWeekday",
    "state",
    "versionId"
})
public record WeekTemplateVersionSummaryVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String versionId,
    @NotNull @Valid LocalDate effectiveFromDate,
    @NotNull @Valid WeekTemplateVersionState state,
    @NotNull @Size(min = 7, max = 7) List<@Min(0) Integer> slotCountsByWeekday,
    @NotNull Boolean sameAcrossWeek,
    @NotNull @Min(0) Integer exceptionCount) {
}
