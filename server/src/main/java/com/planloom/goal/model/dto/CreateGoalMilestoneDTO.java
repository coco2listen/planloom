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
 * 初始里程碑直接属于目标，可另归入一个阶段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateGoalMilestoneDTO(
    @NotNull @Size(min = 1, max = 64) String clientRef,
    @JsonSetter(nulls = Nulls.FAIL) String phaseRef,
    @NotNull @Size(min = 1, max = 200) String name,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
    @JsonSetter(nulls = Nulls.FAIL) LocalDate expectedDate,
    @JsonSetter(nulls = Nulls.FAIL) List<@NotNull @Valid ConditionDTO> conditions) {
    public CreateGoalMilestoneDTO {
        conditions = conditions == null ? List.of() : conditions;
    }

    /**
     * 里程碑的初始成果条件。
     *
     * @author silas
     * @since 2026-11-20
     */
    @Builder
    @Jacksonized
    public record ConditionDTO(
        @NotNull @Size(min = 1, max = 2000) String content,
        @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "[0-9]{1,19}") String referencedMilestoneId) {
    }
}
