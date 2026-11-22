package com.planloom.integration.model.vo;

import jakarta.validation.constraints.NotNull;

/**
 * 同名 MCP 或 Skill 的实际指向。
 *
 * @author silas
 * @since 2026-11-21
 */
public record IntegrationConflictVO(@NotNull String name, @NotNull String existingTarget) {
}
