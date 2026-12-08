package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.enums.GoalNature;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;

public interface GoalRequestDTO {
    @Builder
    @Jacksonized
    public record ChangeGoalRouteDTO(
        @NotNull @Size(min = 1) List<@NotNull @Valid RouteEditDTO> edits) {
    }

    @Builder
    @Jacksonized
    public record CreateGoalDTO(
        @NotNull @Size(min = 1, max = 200) String name,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String currentLevel,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String expectedOutcome,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String completionCriteria,
        @JsonSetter(nulls = Nulls.SET) LocalDate deadlineDate,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String resourceLimits,
        @JsonSetter(nulls = Nulls.FAIL) Priority priority,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonSetter(nulls = Nulls.SET) GoalNature nature,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String progressNote,
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonSetter(nulls = Nulls.FAIL) Boolean recentFocus,
        @JsonSetter(nulls = Nulls.FAIL) List<@NotNull @Valid CreateGoalPhaseDTO> phases,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) @JsonSetter(nulls = Nulls.FAIL) List<
            @NotNull @Valid CreateGoalTaskDTO> tasks,
        @JsonSetter(nulls = Nulls.FAIL) List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> predecessorGoalIds) {
        public CreateGoalDTO {
            phases = phases == null ? List.of() : phases;
            tasks = tasks == null ? List.of() : tasks;
            predecessorGoalIds = predecessorGoalIds == null ? List.of() : predecessorGoalIds;
        }
    }

    @Builder
    @Jacksonized
    public record CreateGoalPhaseDTO(
        @NotNull @Size(min = 1, max = 64) String clientRef,
        @NotNull @Size(min = 1, max = 200) String name,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
        @JsonSetter(nulls = Nulls.FAIL) List<@NotNull String> predecessorRefs,
        @JsonSetter(nulls = Nulls.FAIL) LocalDate expectedDate) {
        public CreateGoalPhaseDTO {
            predecessorRefs = predecessorRefs == null ? List.of() : predecessorRefs;
        }

    }

    @Builder
    @Jacksonized
    public record CreateGoalTaskDTO(
        @NotNull @Size(min = 1, max = 64) String clientRef,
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
        @JsonSetter(nulls = Nulls.FAIL) String parentRef,
        @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "^[0-9]{1,19}$") String parentTaskId,
        @JsonSetter(nulls = Nulls.FAIL) List<@NotNull @Valid CreateGoalTaskDependencyDTO> dependencies,
        @NotNull @Size(min = 1, max = 64) String phaseRef) {
        public CreateGoalTaskDTO {
            dependencies = dependencies == null ? List.of() : dependencies;
        }

    }

    @Builder
    @Jacksonized
    public record CreateGoalTaskDependencyDTO(
        @JsonSetter(nulls = Nulls.FAIL) String taskRef,
        @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
        @JsonSetter(nulls = Nulls.FAIL) @Size(min = 1, max = 2000) String unmetReason) {

    }

    @Builder
    @Jacksonized
    public record CreatePhaseDTO(
        @NotNull @Size(min = 1, max = 200) String name,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
        List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> predecessorPhaseIds,
        LocalDate expectedDate) {
        public CreatePhaseDTO {
            predecessorPhaseIds = predecessorPhaseIds == null ? List.of() : predecessorPhaseIds;
        }
    }

    public record GoalListQueryDTO(
        String q, Set<Status> statuses, Set<Priority> priorities, Deadline deadline, LocalDate deadlineFrom,
        LocalDate deadlineTo, boolean includeArchived, boolean includeDependencyBlockers, Sort sort) {
        public enum StatusFilter {
            ACTIVE,
            PAUSED,
            COMPLETED,
            CANCELLED,
            ALL
        }

        public enum Deadline {
            OVERDUE,
            DUE_WITHIN_7_DAYS,
            NONE,
            RANGE
        }

        public enum Sort {
            PRIORITY,
            DEADLINE,
            UPDATED_AT,
            CREATED_AT,
            INVESTMENT,
            NAME
        }

        public static Set<Status> statuses(List<StatusFilter> filter) {
            if (filter == null) {
                return Set.of(Status.ACTIVE, Status.PAUSED);
            }
            if (filter.equals(List.of(StatusFilter.ALL))) {
                return Set.of();
            }
            return filter.stream().map(value -> Status.valueOf(value.name()))
                .collect(java.util.stream.Collectors.toSet());
        }
    }

    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
    @JsonSubTypes({
        @JsonSubTypes.Type(value = RouteEditDTO.AddPhaseDTO.class, name = "ADD_PHASE"),
        @JsonSubTypes.Type(value = RouteEditDTO.CancelPhaseDTO.class, name = "CANCEL_PHASE"),
        @JsonSubTypes.Type(value = RouteEditDTO.AddPrecedenceDTO.class, name = "ADD_PRECEDENCE"),
        @JsonSubTypes.Type(value = RouteEditDTO.RemovePrecedenceDTO.class, name = "REMOVE_PRECEDENCE"),
        @JsonSubTypes.Type(value = RouteEditDTO.AddTaskDTO.class, name = "ADD_TASK"),
        @JsonSubTypes.Type(value = RouteEditDTO.UpdateTaskScopeDTO.class, name = "UPDATE_TASK_SCOPE"),
        @JsonSubTypes.Type(value = RouteEditDTO.CancelTaskDTO.class, name = "CANCEL_TASK")
    })
    public sealed interface RouteEditDTO {
        String ID = "[0-9]{1,19}";

        record AddPhaseDTO(@NotNull @Valid NewPhaseDTO addPhase) implements RouteEditDTO {
        }

        record CancelPhaseDTO(@NotNull @Valid PhaseIdDTO cancelPhase) implements RouteEditDTO {
        }

        record AddPrecedenceDTO(@NotNull @Valid NewPrecedenceDTO addPrecedence) implements RouteEditDTO {
        }

        record RemovePrecedenceDTO(@NotNull @Valid PrecedenceIdsDTO removePrecedence) implements RouteEditDTO {
        }

        record AddTaskDTO(@NotNull @Valid NewTaskDTO addTask) implements RouteEditDTO {
        }

        record UpdateTaskScopeDTO(@NotNull @Valid TaskScopeDTO updateTaskScope) implements RouteEditDTO {
        }

        record CancelTaskDTO(@NotNull @Valid TaskIdDTO cancelTask) implements RouteEditDTO {
        }

        @Builder
        @Jacksonized
        record NewTaskDTO(@NotNull @Size(min = 1, max = 64) String clientRef,
            @NotNull @Size(min = 1, max = 200) String name, @Pattern(regexp = ID) String parentTaskId,
            @NotNull @Valid PhaseRefDTO phase,
            @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String executionScope,
            @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String completionCriteria) {
        }

        @Builder
        @Jacksonized
        record TaskScopeDTO(@NotNull @Pattern(regexp = ID) String taskId,
            JsonNullable<@Size(max = 4000) String> executionScope,
            JsonNullable<@Size(max = 4000) String> completionCriteria) {
        }

        record TaskIdDTO(@NotNull @Pattern(regexp = ID) String taskId) {
        }

        @Builder
        @Jacksonized
        record NewPhaseDTO(@NotNull @Size(min = 1, max = 64) String clientRef,
            @NotNull @Size(min = 1, max = 200) String name,
            @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
            LocalDate expectedDate) {
        }

        record PhaseIdDTO(@NotNull @Pattern(regexp = ID) String phaseId) {
        }

        @Builder
        @Jacksonized
        record PhaseRefDTO(@Pattern(regexp = ID) String phaseId, @Size(min = 1, max = 64) String clientRef) {
            public PhaseRefDTO {
                if ((phaseId == null) == (clientRef == null)) {
                    throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "阶段引用必须指定一种标识");
                }
            }
        }

        record NewPrecedenceDTO(@NotNull @Valid PhaseRefDTO predecessor, @NotNull @Valid PhaseRefDTO successor) {
        }

        record PrecedenceIdsDTO(@NotNull @Pattern(regexp = ID) String predecessorPhaseId,
            @NotNull @Pattern(regexp = ID) String successorPhaseId) {
        }

    }

    @Builder
    @Jacksonized
    public record SwitchPhaseDTO(@NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> startPhaseIds) {
    }

    @Builder
    @Jacksonized
    public record UpdateGoalDTO(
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
        @JsonInclude(JsonInclude.Include.NON_NULL) @JsonSetter(nulls = Nulls.FAIL) Boolean recentFocus,
        @JsonSetter(nulls = Nulls.FAIL) List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> predecessorGoalIds) {
    }

    @Builder
    @Jacksonized
    public record UpdatePhaseDTO(
        @Size(min = 1, max = 200) String name,
        JsonNullable<@Size(max = 4000) String> description,
        JsonNullable<LocalDate> expectedDate,
        List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> predecessorPhaseIds) {
    }
}
