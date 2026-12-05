package com.planloom.goal.model.dto;

import jakarta.validation.constraints.Size;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateInfoDTO(
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> description) {
}
