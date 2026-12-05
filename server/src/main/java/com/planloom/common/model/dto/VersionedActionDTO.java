package com.planloom.common.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import tools.jackson.databind.annotation.JsonDeserialize;

@Builder
@Jacksonized
public record VersionedActionDTO(
    @JsonDeserialize(using = BaseVersionDeserializer.class) @NotNull @Min(0L) Long baseVersion) {
}
