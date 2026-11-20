package com.planloom.common.model.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 本地日期时间及用于消歧的偏移。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record LocalDateTimeDTO(
    @NotNull @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$") String local,
    JsonNullable<@Min(-1080) @Max(1080) Integer> offsetMinutes) {
    public LocalDateTimeDTO {
        offsetMinutes = offsetMinutes == null ? JsonNullable.undefined() : offsetMinutes;
    }
}
