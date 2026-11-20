package com.planloom.schedule.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 待预览的周模板及编辑基准。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record WeekTemplateDraftDTO(
    JsonNullable<@Pattern(regexp = "^[0-9]{1,19}$") String> baseCurrentVersionId,
    JsonNullable<@Min(0L) Long> basePendingVersion,
    JsonNullable<@Pattern(regexp = "^[0-9]{1,19}$") String> basePendingVersionId,
    @NotNull @Valid LocalDate effectiveFromDate,
    @NotNull @Size(min = 1) List<@Valid WeekTemplateSlotDTO> slots) {
    public WeekTemplateDraftDTO {
        baseCurrentVersionId = baseCurrentVersionId == null ? JsonNullable.undefined() : baseCurrentVersionId;
        basePendingVersion = basePendingVersion == null ? JsonNullable.undefined() : basePendingVersion;
        basePendingVersionId = basePendingVersionId == null ? JsonNullable.undefined() : basePendingVersionId;
    }
}
