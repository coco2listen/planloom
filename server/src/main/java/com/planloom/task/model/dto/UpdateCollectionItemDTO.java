package com.planloom.task.model.dto;

import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

@Builder
@Jacksonized
public record UpdateCollectionItemDTO(JsonNullable<@Size(max = 200) String> title,
    JsonNullable<@Size(max = 4000) String> content) {
}
