package com.planloom.task.model.dto;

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
 * Web 根任务的创建字段。
 *
 * @author silas
 * @since 2026-11-20
 */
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
    @NotNull @Size(min = 1) List<@NotNull @Valid TaskAttributionDTO> attributions) {

}
