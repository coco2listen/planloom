package com.planloom.rule.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 普通编辑规则正文。
 *
 * @author silas
 * @since 2026-11-20
 */
public record UpdateRuleTextDTO(
    @NotNull @Min(0) Long baseVersion, @NotNull @Size(min = 1, max = 4000) String body) {
}
