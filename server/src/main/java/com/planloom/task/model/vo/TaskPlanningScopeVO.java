package com.planloom.task.model.vo;

import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

import com.fasterxml.jackson.annotation.JsonInclude;

public record TaskPlanningScopeVO(@JsonInclude(ALWAYS) String description, @JsonInclude(ALWAYS) String executionScope,
    @JsonInclude(ALWAYS) String completionCriteria) {
}
