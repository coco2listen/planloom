package com.planloom.decision.model.dto;

import com.planloom.decision.model.enums.DecisionStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 经 MCP 修改已提交的决策字段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateDecisionDTO(
    @NotNull @Min(0) Long baseVersion,
    @Size(min = 1, max = 2000) String question,
    JsonNullable<@Size(max = 4000) String> conclusion,
    DecisionStatus status,
    List<@NotNull @Valid DecisionLinkDTO> links,
    List<@NotNull @Pattern(regexp = "^[0-9]{1,19}$") String> dependsOnDecisionIds) {
}
