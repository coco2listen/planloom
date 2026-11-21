package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 初始阶段可前向引用同一请求中的阶段和里程碑。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateGoalPhaseDTO(
    @NotNull @Size(min = 1, max = 64) String clientRef,
    @NotNull @Size(min = 1, max = 200) String name,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String description,
    @JsonSetter(nulls = Nulls.FAIL) List<@NotNull String> predecessorRefs,
    @JsonSetter(nulls = Nulls.FAIL) List<@NotNull @Valid ExitConditionDTO> exitConditions) {
    public CreateGoalPhaseDTO {
        predecessorRefs = predecessorRefs == null ? List.of() : predecessorRefs;
        exitConditions = exitConditions == null ? List.of() : exitConditions;
    }

    /**
     * 阶段的初始退出条件，可引用本阶段里程碑。
     *
     * @author silas
     * @since 2026-11-20
     */
    @Builder
    @Jacksonized
    public record ExitConditionDTO(
        @NotNull @Size(min = 1, max = 2000) String content,
        @JsonSetter(nulls = Nulls.FAIL) String referencedMilestoneRef) {
    }
}
