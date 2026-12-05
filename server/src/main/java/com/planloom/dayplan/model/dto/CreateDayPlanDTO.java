package com.planloom.dayplan.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record CreateDayPlanDTO(@NotNull List<@NotNull @Valid CreateDayPlanItemDTO> items) {
}
