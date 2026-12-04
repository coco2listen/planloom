package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.enums.GoalNature;
import com.planloom.common.model.dto.BaseVersionDeserializer;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.Builder;
import tools.jackson.databind.annotation.JsonDeserialize;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * Web 与 MCP 共用的目标属性修改请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateGoalDTO(
    @JsonDeserialize(using = BaseVersionDeserializer.class) @Min(0) Long baseVersion,
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> description,
    JsonNullable<@Size(max = 4000) String> currentLevel,
    JsonNullable<@Size(max = 4000) String> expectedOutcome,
    JsonNullable<@Size(max = 4000) String> completionCriteria,
    JsonNullable<LocalDate> deadlineDate,
    JsonNullable<@Size(max = 4000) String> resourceLimits,
    Priority priority,
    @JsonInclude(JsonInclude.Include.NON_NULL) JsonNullable<GoalNature> nature,
    @JsonInclude(JsonInclude.Include.NON_NULL) JsonNullable<@Size(max = 4000) String> progressNote,
    @JsonInclude(JsonInclude.Include.NON_NULL) @JsonSetter(nulls = Nulls.FAIL) Boolean recentFocus) {
}
