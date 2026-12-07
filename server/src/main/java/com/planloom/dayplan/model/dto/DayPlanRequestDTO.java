package com.planloom.dayplan.model.dto;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemKind;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanWorkIntent;
import com.planloom.repetition.model.dto.RepetitionRequestDTO.ReviewRefDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

public interface DayPlanRequestDTO {
    public record CreateDayPlanDTO(@NotNull List<@NotNull @Valid CreateDayPlanItemDTO> items) {
    }

    @Builder
    @Jacksonized
    public record CreateDayPlanItemDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        JsonNullable<@Size(max = 2000) String> aiReason,
        @NotNull @Valid PlanItemKind kind,
        @Valid ReviewRefDTO review,
        @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
        @NotNull @Valid TimeRangeDTO timeRange,
        PlanWorkIntent workIntent) {
        public CreateDayPlanItemDTO {
            aiReason = aiReason == null ? JsonNullable.undefined() : aiReason;
        }
    }

    @Builder
    @Jacksonized
    public record CreatePlanItemDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        JsonNullable<@Size(max = 2000) String> aiReason,
        @NotNull @Valid PlanItemKind kind,
        @Valid ReviewRefDTO review,
        @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
        @NotNull @Valid TimeRangeDTO timeRange,
        PlanWorkIntent workIntent) {
    }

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

    @Builder
    @Jacksonized
    public record UpdatePlanItemDTO(
        @NotNull @Valid TimeRangeDTO timeRange) {
    }
}
