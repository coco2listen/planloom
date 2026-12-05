package com.planloom.goal.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdatePhaseDTO(
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> description,
    List<@NotNull @Valid ConditionDTO> exitConditions) {
}
