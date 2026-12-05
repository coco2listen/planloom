package com.planloom.rule.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateRuleTextDTO(
    @NotNull @Size(min = 1, max = 4000) String body) {
}
