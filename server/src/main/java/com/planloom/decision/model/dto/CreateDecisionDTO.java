package com.planloom.decision.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.decision.model.enums.DecisionStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 经 MCP 创建决策及其关联与依赖。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateDecisionDTO(
    @NotNull @Size(min = 1, max = 2000) String question,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String conclusion,
    @NotNull DecisionStatus status,
    List<@NotNull @Valid DecisionLinkDTO> links,
    List<@NotNull @Pattern(regexp = "^[0-9]{1,19}$") String> dependsOnDecisionIds) {
}
