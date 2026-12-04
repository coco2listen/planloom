package com.planloom.task.model.dto;

import com.planloom.common.model.dto.BaseVersionDeserializer;
import com.planloom.goal.model.entity.Goal.Priority;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * MCP 提交的任务属性、父子及依赖修改。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateTaskDTO(
    @JsonDeserialize(using = BaseVersionDeserializer.class) @Min(0) Long baseVersion,
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> description,
    @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    Priority priority,
    JsonNullable<LocalDate> dueDate,
    JsonNullable<@Min(1) Integer> estimatedMinutes,
    JsonNullable<@Size(max = 4000) String> completionCriteria,
    JsonNullable<@Size(max = 4000) String> executionScope,
    JsonNullable<@Size(min = 1, max = 2000) String> waitingFor,
    JsonNullable<@Size(max = 4000) String> materials,
    JsonNullable<@Size(max = 4000) String> steps,
    Boolean needsReview,
    JsonNullable<@Pattern(regexp = "^[0-9]{1,19}$") String> parentTaskId,
    @AssertTrue Boolean clearOwnAttributions,
    List<@NotNull @Valid TaskDependencyDTO> dependencies) {

    /**
     * 取出两种编辑入口共享的属性。
     *
     * @return 待合并的属性
     */
    public UpdateTaskDetailsDTO details() {
        return new UpdateTaskDetailsDTO(baseVersion, name, description, activityTagId, priority, dueDate,
            estimatedMinutes, completionCriteria, executionScope, waitingFor, materials, steps, needsReview);
    }
}
