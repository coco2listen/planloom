package com.planloom.goal.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record SwitchPhaseDTO(@NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> completePhaseIds,
    @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> startPhaseIds) {
}
