package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.enums.GoalNature;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * MCP 创建目标及初始路线。
 *
 * @author silas
 * @since 2026-11-20
 */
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
    @JsonSetter(nulls = Nulls.FAIL) List<@NotNull @Valid CreateGoalMilestoneDTO> milestones,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) @JsonSetter(nulls = Nulls.FAIL) List<
        @NotNull @Valid CreateGoalTaskDTO> tasks) {
    public CreateGoalDTO {
        phases = phases == null ? List.of() : phases;
        milestones = milestones == null ? List.of() : milestones;
        tasks = tasks == null ? List.of() : tasks;
    }
}
