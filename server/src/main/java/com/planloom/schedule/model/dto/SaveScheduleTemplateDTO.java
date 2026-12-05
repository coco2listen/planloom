package com.planloom.schedule.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record SaveScheduleTemplateDTO(
    @NotNull @Size(max = 1440) List<@NotNull @Valid ScheduleTemplateSlotDTO> baseSlots) {
}
