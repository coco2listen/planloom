package com.planloom.rule.model.dto;

import com.planloom.common.model.dto.BaseVersionDeserializer;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * 普通编辑规则正文。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateRuleTextDTO(
    @JsonDeserialize(using = BaseVersionDeserializer.class) @Min(0) Long baseVersion,
    @NotNull @Size(min = 1, max = 4000) String body) {
}
