package com.planloom.rule.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 预览恢复及重新指定目标的影响。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record EnableRuleDraftDTO(
    @NotNull @Min(0) Long baseVersion, @Size(min = 1) List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds) {
}
