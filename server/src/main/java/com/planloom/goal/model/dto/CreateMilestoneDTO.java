package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 在目标下新建里程碑，可选归入同一目标的阶段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateMilestoneDTO(
    @Pattern(regexp = "[0-9]{1,19}") String phaseId,
    @NotNull @Size(min = 1, max = 200) String name,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
    LocalDate expectedDate,
    List<@NotNull @Valid ConditionDTO> conditions) {
    public CreateMilestoneDTO {
        conditions = conditions == null ? List.of() : conditions;
    }
}
