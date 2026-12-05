package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Min;

public record MissingBreakConflictDetailVO(@Min(0) long gapMinutes, @Min(0) int requiredMinutes,
    @Min(1) Integer focusLimitMinutes,
    @JsonInclude(JsonInclude.Include.NON_DEFAULT) boolean delayedRestUnavailable) {
}
