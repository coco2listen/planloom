package com.planloom.schedule.model.dto;

import com.planloom.common.model.dto.LocalDateTimeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 可锚定业务日界的作息例外时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record ExceptionSlotDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    JsonNullable<@Valid LocalDateTimeDTO> end,
    @NotNull Boolean fixedOccupied,
    JsonNullable<@Valid LocalDateTimeDTO> start) {
    public ExceptionSlotDTO {
        end = end == null ? JsonNullable.undefined() : end;
        start = start == null ? JsonNullable.undefined() : start;
    }
}
