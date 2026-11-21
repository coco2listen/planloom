package com.planloom.goal.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * MCP 提交原子路线编辑列表及其预期目标版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record ChangeGoalRouteDTO(@NotNull @Min(0) Long baseVersion, @Size(min = 1, max = 2000) String aiNote,
    @Pattern(regexp = "[0-9]{1,19}") String supersedesPendingChangeId,
    @NotNull @Size(min = 1) List<@NotNull @Valid RouteEditDTO> edits) {
}
