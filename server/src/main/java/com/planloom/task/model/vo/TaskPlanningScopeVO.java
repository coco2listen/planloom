package com.planloom.task.model.vo;

import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * 任务候选对比所需的说明、范围与预期成果。
 *
 * @author silas
 * @since 2026-12-03
 */
public record TaskPlanningScopeVO(@JsonInclude(ALWAYS) String description, @JsonInclude(ALWAYS) String executionScope,
    @JsonInclude(ALWAYS) String completionCriteria) {
}
