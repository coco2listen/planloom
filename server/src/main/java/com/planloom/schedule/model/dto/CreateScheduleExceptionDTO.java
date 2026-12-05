package com.planloom.schedule.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record CreateScheduleExceptionDTO(
    @NotNull @Valid LocalDate businessDate,
    @NotNull @Size(max = 1440) List<@NotNull @Valid ExceptionSlotDTO> slots) {
}
