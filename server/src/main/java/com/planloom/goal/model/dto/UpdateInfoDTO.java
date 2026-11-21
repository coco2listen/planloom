package com.planloom.goal.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * Web 修改阶段或里程碑的名称与说明。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateInfoDTO(
    @NotNull @Min(0) Long baseVersion,
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> description) {
}
