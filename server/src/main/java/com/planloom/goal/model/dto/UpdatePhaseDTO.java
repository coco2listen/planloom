package com.planloom.goal.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * MCP 修改阶段信息及未开始阶段的退出条件。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdatePhaseDTO(
    @NotNull @Min(0) Long baseVersion,
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> description,
    List<@NotNull @Valid ConditionDTO> exitConditions) {
}
