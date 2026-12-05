package com.planloom.goal.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record ChangeGoalRouteDTO(
    @NotNull @Size(min = 1) List<@NotNull @Valid RouteEditDTO> edits) {
}
