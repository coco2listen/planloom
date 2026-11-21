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
 * 根任务的一条目标归属。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record TaskAttributionDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String goalId,
    @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "^[0-9]{1,19}$") String phaseId,
    @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "^[0-9]{1,19}$") String milestoneId) {

}
