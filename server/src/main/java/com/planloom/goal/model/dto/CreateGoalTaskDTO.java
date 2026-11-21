package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.goal.model.entity.Goal.Priority;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 创建目标时前向引用临时标识的任务。
 *
 * @author silas
 * @since 2026-11-20
 */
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
    @JsonSetter(nulls = Nulls.FAIL) @Valid AttributionDTO attribution) {
    public CreateGoalTaskDTO {
        dependencies = dependencies == null ? List.of() : dependencies;
    }

    /**
     * 初始根任务在新目标中的归属。
     *
     * @author silas
     * @since 2026-11-20
     */
    @Builder
    @Jacksonized
    public record AttributionDTO(
        @JsonSetter(nulls = Nulls.FAIL) String phaseRef,
        @JsonSetter(nulls = Nulls.FAIL) String milestoneRef) {
    }
}
