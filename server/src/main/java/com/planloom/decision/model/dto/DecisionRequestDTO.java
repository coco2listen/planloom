package com.planloom.decision.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.decision.model.enums.DecisionEnums.DecisionStatus;
import com.planloom.decision.model.enums.DecisionEnums.LinkTargetType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

public interface DecisionRequestDTO {
    @Builder
    @Jacksonized
    public record CreateDecisionDTO(
        @NotNull @Size(min = 1, max = 2000) String question,
        @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String conclusion,
        @NotNull DecisionStatus status,
        List<@NotNull @Valid DecisionLinkDTO> links,
        List<@NotNull @Pattern(regexp = "^[0-9]{1,19}$") String> dependsOnDecisionIds) {
    }

    public record DecisionLinkDTO(
        @NotNull LinkTargetType targetType,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String targetId) {
    }

    @Builder
    @Jacksonized
    public record UpdateDecisionDTO(
        @Size(min = 1, max = 2000) String question,
        JsonNullable<@Size(max = 4000) String> conclusion,
        DecisionStatus status,
        List<@NotNull @Valid DecisionLinkDTO> links,
        List<@NotNull @Pattern(regexp = "^[0-9]{1,19}$") String> dependsOnDecisionIds) {
    }
}
