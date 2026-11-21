package com.planloom.goal.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 普通写入的成果条件，阶段退出条件可引用本阶段的里程碑。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record ConditionDTO(
    @NotNull @Size(min = 1, max = 2000) String content,
    @Pattern(regexp = "[0-9]{1,19}") String referencedMilestoneId) {
}
