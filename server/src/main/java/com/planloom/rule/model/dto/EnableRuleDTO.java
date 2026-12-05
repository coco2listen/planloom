package com.planloom.rule.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record EnableRuleDTO(
    @Size(min = 1) List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds) {
}
