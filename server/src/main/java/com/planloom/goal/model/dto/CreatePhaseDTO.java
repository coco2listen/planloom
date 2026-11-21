package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 在已有目标路线尾部新增未开始阶段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreatePhaseDTO(
    @NotNull @Min(0) Long baseVersion,
    @NotNull @Size(min = 1, max = 200) String name,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
    List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> predecessorPhaseIds,
    List<@NotNull @Valid ConditionDTO> exitConditions) {
    public CreatePhaseDTO {
        predecessorPhaseIds = predecessorPhaseIds == null ? List.of() : predecessorPhaseIds;
        exitConditions = exitConditions == null ? List.of() : exitConditions;
    }
}
