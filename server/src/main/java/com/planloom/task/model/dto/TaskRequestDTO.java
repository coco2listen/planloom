package com.planloom.task.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.goal.model.dto.GoalRequestDTO.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.enums.TaskEnums.StartedFilter;
import com.planloom.task.model.enums.TaskEnums.TaskNoteKind;
import com.planloom.task.model.enums.TaskEnums.TaskSort;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.format.annotation.DateTimeFormat;

public interface TaskRequestDTO {
    public record CreateCollectionItemDTO(@NotBlank @Size(max = 200) String title,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String content) {
    }

    public record CreateItemCollectionDTO(
        @NotBlank @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
        @NotBlank @Size(max = 200) String name) {
    }

    @Builder
    @Jacksonized
    public record CreateRootTaskDTO(
        @NotNull @Size(min = 1, max = 200) String name,
        @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        @JsonSetter(nulls = Nulls.FAIL) Priority priority,
        @JsonSetter(nulls = Nulls.FAIL) LocalDate dueDate,
        @JsonSetter(nulls = Nulls.FAIL) @Min(1) Integer estimatedMinutes,
        @JsonSetter(nulls = Nulls.FAIL) @Size(max = 4000) String completionCriteria,
        @JsonSetter(nulls = Nulls.FAIL) @Size(max = 4000) String executionScope,
        @Pattern(regexp = "^[0-9]{1,19}$") String phaseId) {

    }

    @Builder
    @Jacksonized
    public record CreateTaskDTO(
        @NotNull @Size(min = 1, max = 200) String name,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
        @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        @JsonSetter(nulls = Nulls.FAIL) Priority priority,
        @JsonSetter(nulls = Nulls.SET) LocalDate dueDate,
        @JsonSetter(nulls = Nulls.SET) @Min(1) Integer estimatedMinutes,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String completionCriteria,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String executionScope,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String materials,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String steps,
        @JsonSetter(nulls = Nulls.FAIL) boolean needsReview,
        @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "^[0-9]{1,19}$") String parentTaskId,
        @JsonSetter(nulls = Nulls.FAIL) List<@NotNull @Valid CreateTaskDependencyDTO> dependencies,
        @Pattern(regexp = "^[0-9]{1,19}$") String phaseId) {
        public CreateTaskDTO {
            dependencies = dependencies == null ? List.of() : dependencies;
        }
    }

    @Builder
    @Jacksonized
    public record CreateTaskDependencyDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String dependsOnTaskId,
        @JsonSetter(nulls = Nulls.FAIL) @Size(min = 1, max = 2000) String unmetReason) {

    }

    public record RecordItemProcessingDTO(
        @NotBlank @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
        @NotNull LocalDate businessDate,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String result) {
    }

    @Builder
    @Jacksonized
    public record TaskDependencyDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String dependsOnTaskId,
        @JsonSetter(nulls = Nulls.FAIL) @Size(min = 1, max = 2000) String unmetReason) {

    }

    public record TaskExecutionFactSearchDTO(
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
        @Pattern(regexp = "[^\\x00]*") @Size(min = 1, max = 200) String q,
        @Size(min = 1, max = 512) String before,
        @Min(1) @Max(30) Integer limit) {
    }

    public record TaskListQueryDTO(
        String q, Set<Long> goalIds, boolean includeIndependent, Set<Long> activityTagIds, Set<Priority> priorities,
        Deadline deadline, LocalDate deadlineFrom, LocalDate deadlineTo, Set<TaskStatus> statuses,
        StartedFilter started,
        boolean includeArchived, Boolean schedulable, TaskSort sort, boolean includeUnmetPredecessors,
        boolean includeScope) {
    }

    @Builder
    @Jacksonized
    public record UpdateCollectionItemDTO(JsonNullable<@Size(max = 200) String> title,
        JsonNullable<@Size(max = 4000) String> content) {
    }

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

    @Builder
    @Jacksonized
    public record UpdateTaskDetailsDTO(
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
        Boolean needsReview) {
    }

    @Builder
    @Jacksonized
    public record UpdateTaskNoteDTO(@Size(min = 1, max = 200) @Pattern(regexp = "[^\\x00]*") String stageName,
        @NotNull TaskNoteKind kind, @NotNull @Size(max = 4000) @Pattern(regexp = "[^\\x00]*") String content) {
    }
}
