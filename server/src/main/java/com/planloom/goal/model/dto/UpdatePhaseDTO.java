package com.planloom.goal.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.time.LocalDate;
import jakarta.validation.constraints.Pattern;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdatePhaseDTO(
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> description,
    JsonNullable<LocalDate> expectedDate,
    List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> predecessorPhaseIds) {
}
