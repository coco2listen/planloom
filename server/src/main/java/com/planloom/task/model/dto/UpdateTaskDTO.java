package com.planloom.task.model.dto;

import com.planloom.goal.model.entity.Goal.Priority;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import jakarta.validation.Valid;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

@Builder
@Jacksonized
public record UpdateTaskDTO(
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
    JsonNullable<@Pattern(regexp = "^[0-9]{1,19}$") String> phaseId,
    List<@NotNull @Valid TaskDependencyDTO> dependencies) {

    public UpdateTaskDetailsDTO details() {
        return new UpdateTaskDetailsDTO(name, description, activityTagId, priority, dueDate,
            estimatedMinutes, completionCriteria, executionScope, waitingFor, materials, steps, needsReview);
    }
}
