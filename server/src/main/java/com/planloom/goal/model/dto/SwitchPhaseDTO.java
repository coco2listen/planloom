package com.planloom.goal.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * MCP 提议一批原子阶段状态变化。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record SwitchPhaseDTO(@NotNull @Min(0) Long baseVersion,
    @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> completePhaseIds,
    @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> startPhaseIds,
    @Size(min = 1, max = 2000) String aiNote, @Pattern(regexp = "[0-9]{1,19}") String supersedesPendingChangeId) {
}
