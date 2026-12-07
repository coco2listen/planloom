package com.planloom.schedule.model.dto;

import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ScheduleEnums.ColorKey;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

public interface ScheduleRequestDTO {
    @Builder
    @Jacksonized
    public record CreateActivityTagDTO(
        @NotNull @Valid ActivityTagCategory category,
        @NotNull @Valid ColorKey colorKey,
        Boolean includeInPlan,
        @NotNull @Size(min = 1, max = 200) String name) {
    }

    @Builder
    @Jacksonized
    public record CreateScheduleExceptionDTO(
        @NotNull @Valid LocalDate businessDate,
        @NotNull @Size(max = 1440) List<@NotNull @Valid ExceptionSlotDTO> slots) {
    }

    @Builder
    @Jacksonized
    public record ExceptionSlotDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        JsonNullable<@Valid LocalDateTimeDTO> end,
        @NotNull Boolean fixedOccupied,
        JsonNullable<@Valid LocalDateTimeDTO> start) {
        public ExceptionSlotDTO {
            end = end == null ? JsonNullable.undefined() : end;
            start = start == null ? JsonNullable.undefined() : start;
        }
    }

    public record SaveScheduleTemplateDTO(
        @NotNull @Size(max = 1440) List<@NotNull @Valid ScheduleTemplateSlotDTO> baseSlots) {
    }

    public record ScheduleTemplateSlotDTO(
        @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String startTime,
        @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String endTime,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        @NotNull Boolean fixedOccupied) {
    }

    @Builder
    @Jacksonized
    public record UpdateActivityTagDTO(
        @Valid ColorKey colorKey,
        Boolean includeInPlan,
        @Size(min = 1, max = 200) String name) {
    }

    @Builder
    @Jacksonized
    public record UpdateScheduleExceptionDTO(
        @NotNull @Size(max = 1440) List<@NotNull @Valid ExceptionSlotDTO> slots) {
    }

    @Builder
    @Jacksonized
    public record UpdateScheduleSettingsDTO(
        @Min(1) Integer focusMinutes,
        Boolean researchAdviceEnabled,
        @Min(0) Integer restMinutes) {
    }
}
