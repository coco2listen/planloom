package com.planloom.schedule.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 基于编辑版本替换作息例外全部时段的参数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateScheduleExceptionDTO(
    @NotNull @Min(0L) Long baseVersion,
    @NotNull @Size(max = 1440) List<@NotNull @Valid ExceptionSlotDTO> slots) {
}
