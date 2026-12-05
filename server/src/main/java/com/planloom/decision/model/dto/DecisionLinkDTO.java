package com.planloom.decision.model.dto;

import com.planloom.decision.model.enums.LinkTargetType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record DecisionLinkDTO(
    @NotNull LinkTargetType targetType,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String targetId) {
}
