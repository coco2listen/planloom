package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.schedule.model.enums.WeekTemplateVersionState;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 一个周模板版本的编辑与生效信息。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"effectiveFromDate", "state", "updatedAt", "version", "versionId"})
public record WeekTemplateVersionVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String versionId,
    @NotNull @Min(0L) Long version,
    @NotNull @Valid LocalDate effectiveFromDate,
    @NotNull @Valid WeekTemplateVersionState state,
    @NotNull @Valid OffsetDateTime updatedAt) {
}
