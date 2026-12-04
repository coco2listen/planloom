package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Min;

/**
 * 专注周期内的休息缺口、专注上限或延后休息占用。
 *
 * @author silas
 * @since 2026-11-20
 */
public record MissingBreakConflictDetailVO(@Min(0) long gapMinutes, @Min(0) int requiredMinutes,
    @Min(1) Integer focusLimitMinutes,
    @JsonInclude(JsonInclude.Include.NON_DEFAULT) boolean delayedRestUnavailable) {
}
