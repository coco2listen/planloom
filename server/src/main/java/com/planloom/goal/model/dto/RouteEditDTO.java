package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.springframework.http.HttpStatus;
import org.openapitools.jackson.nullable.JsonNullable;

@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = RouteEditDTO.AddPhaseDTO.class, name = "ADD_PHASE"),
    @JsonSubTypes.Type(value = RouteEditDTO.CancelPhaseDTO.class, name = "CANCEL_PHASE"),
    @JsonSubTypes.Type(value = RouteEditDTO.AddPrecedenceDTO.class, name = "ADD_PRECEDENCE"),
    @JsonSubTypes.Type(value = RouteEditDTO.RemovePrecedenceDTO.class, name = "REMOVE_PRECEDENCE"),
    @JsonSubTypes.Type(value = RouteEditDTO.ReplacePhaseExitConditionsDTO.class,
        name = "REPLACE_PHASE_EXIT_CONDITIONS"),
    @JsonSubTypes.Type(value = RouteEditDTO.ReplaceMilestoneConditionsDTO.class, name = "REPLACE_MILESTONE_CONDITIONS"),
    @JsonSubTypes.Type(value = RouteEditDTO.MoveMilestoneDTO.class, name = "MOVE_MILESTONE"),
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

    record ReplacePhaseExitConditionsDTO(@NotNull @Valid PhaseConditionsDTO replacePhaseExitConditions)
        implements
            RouteEditDTO {
    }

    record ReplaceMilestoneConditionsDTO(@NotNull @Valid MilestoneConditionsDTO replaceMilestoneConditions)
        implements
            RouteEditDTO {
    }

    record MoveMilestoneDTO(@NotNull @Valid MoveDTO moveMilestone) implements RouteEditDTO {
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
        List<@NotNull @Valid ConditionDTO> exitConditions) {
        public NewPhaseDTO {
            exitConditions = exitConditions == null ? List.of() : List.copyOf(exitConditions);
        }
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

    record PhaseConditionsDTO(@NotNull @Valid PhaseRefDTO phase,
        @NotNull List<@NotNull @Valid ConditionDTO> conditions) {
    }

    record MilestoneConditionsDTO(@NotNull @Pattern(regexp = ID) String milestoneId,
        @NotNull List<@NotNull @Valid ConditionDTO> conditions) {
    }

    record MoveDTO(@NotNull @Pattern(regexp = ID) String milestoneId,
        @JsonProperty(required = true) @JsonSetter(nulls = Nulls.SET) @Valid PhaseRefDTO phase) {
    }
}
