package com.planloom.dayplan.model.dto;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = PlanItemChangeDTO.AddPlanItemChangeDTO.class, name = "ADD"),
    @JsonSubTypes.Type(value = PlanItemChangeDTO.MovePlanItemChangeDTO.class, name = "MOVE"),
    @JsonSubTypes.Type(value = PlanItemChangeDTO.RemovePlanItemChangeDTO.class, name = "REMOVE")
})
public sealed interface PlanItemChangeDTO {
    public record AddPlanItemChangeDTO(@NotNull @Valid CreateDayPlanItemDTO item) implements PlanItemChangeDTO {
    }

    @Builder
    @Jacksonized
    public record MovePlanItemChangeDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
        @NotNull @Valid TimeRangeDTO timeRange) implements PlanItemChangeDTO {
    }

    public record RemovePlanItemChangeDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId) implements PlanItemChangeDTO {
    }
}
