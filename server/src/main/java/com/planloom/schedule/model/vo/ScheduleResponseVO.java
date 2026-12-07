package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.repetition.model.vo.RepetitionResponseVO.RepetitionSettingsVO;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagAction;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ScheduleEnums.ColorKey;
import com.planloom.schedule.model.enums.ScheduleEnums.CoverageIssueKind;
import com.planloom.schedule.model.enums.ScheduleEnums.EffectiveScheduleSource;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public interface ScheduleResponseVO {
    public record ActivityTagListVO(
        @NotNull List<@Valid ActivityTagVO> items,
        @NotNull @Min(0) Integer total) {
    }

    @JsonPropertyOrder({"activityTagId", "builtinCode", "category", "colorKey", "name"})
    public record ActivityTagRefVO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        @NotNull String name,
        @NotNull @Valid ActivityTagCategory category,
        @JsonInclude(JsonInclude.Include.ALWAYS) String builtinCode,
        @JsonInclude(JsonInclude.Include.ALWAYS) String colorKey) {
    }

    @JsonPropertyOrder({
        "activityTagId",
        "allowedActions",
        "builtinCode",
        "category",
        "colorKey",
        "disabledAt",
        "includeInPlan",
        "name"
    })
    public record ActivityTagVO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
        @NotNull String name,
        @NotNull @Valid ActivityTagCategory category,
        @JsonInclude(JsonInclude.Include.ALWAYS) String builtinCode,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ColorKey colorKey,
        @NotNull Boolean includeInPlan,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Valid OffsetDateTime disabledAt,
        @NotNull List<ActivityTagAction> allowedActions) {
    }

    public record BudgetVO(
        @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer allocatableMinutes,
        @NotNull List<@Valid TagMinutesVO> byTag,
        @NotNull @Min(0) Integer fixedOccupiedMinutes) {
    }

    @JsonPropertyOrder({"businessDate", "end", "kind", "start"})
    public record CoverageIssueVO(
        @NotNull @Valid CoverageIssueKind kind,
        @NotNull String start,
        @NotNull String end,
        @Valid LocalDate businessDate) {
    }

    public record DayBoundaryVO(
        @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String localTime,
        @NotNull String timezone) {
    }

    @JsonPropertyOrder({
        "budget",
        "businessDate",
        "configured",
        "endAt",
        "exceptionId",
        "slots",
        "source",
        "startAt"
    })
    public record EffectiveScheduleDayVO(
        @NotNull @Valid LocalDate businessDate,
        @NotNull @Valid OffsetDateTime startAt,
        @NotNull @Valid OffsetDateTime endAt,
        @NotNull Boolean configured,
        @NotNull @Valid EffectiveScheduleSource source,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Pattern(regexp = "^[0-9]{1,19}$") String exceptionId,
        @NotNull List<@Valid EffectiveSlotVO> slots,
        @NotNull @Valid BudgetVO budget) {
    }

    @JsonPropertyOrder({"days", "focusMinutes", "researchAdviceEnabled", "restMinutes"})
    public record EffectiveScheduleVO(
        @NotNull List<@Valid EffectiveScheduleDayVO> days,
        @NotNull @Min(1) Integer focusMinutes,
        @NotNull @Min(0) Integer restMinutes,
        @NotNull Boolean researchAdviceEnabled) {
    }

    @JsonPropertyOrder({
        "activityTag",
        "continuedFrom",
        "continuesUntil",
        "allocatable",
        "anchoredEnd",
        "anchoredStart",
        "endLocal",
        "fixedOccupied",
        "source",
        "startLocal",
        "timeRange"
    })
    public record EffectiveSlotVO(
        @NotNull @Valid TimeRange timeRange,
        @NotNull String startLocal,
        @NotNull String endLocal,
        @NotNull Boolean anchoredStart,
        @NotNull Boolean anchoredEnd,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ActivityTagRefVO activityTag,
        @NotNull Boolean fixedOccupied,
        @NotNull Boolean allocatable,
        @NotNull EffectiveScheduleSource source,
        @JsonInclude(JsonInclude.Include.ALWAYS) String continuedFrom,
        @JsonInclude(JsonInclude.Include.ALWAYS) String continuesUntil) {
    }

    @JsonPropertyOrder({"businessDate", "changedSlotSummary", "editable", "exceptionId", "slots"})
    public record ScheduleExceptionVO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String exceptionId,
        @NotNull @Valid LocalDate businessDate,
        @NotNull List<@Valid EffectiveSlotVO> slots,
        @NotNull List<String> changedSlotSummary,
        @NotNull Boolean editable) {
    }

    public record SchedulePageVO(
        @NotNull Boolean configured,
        @NotNull @Valid DayBoundaryVO dayBoundary,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ScheduleTemplateVO template,
        @NotNull List<@Valid ActivityTagVO> activityTags,
        @NotNull @Valid ScheduleSettingsVO settings,
        @NotNull @Valid RepetitionSettingsVO repetitionSettings) {
    }

    @JsonPropertyOrder({"focusMinutes", "researchAdviceEnabled", "restMinutes"})
    public record ScheduleSettingsVO(
        @NotNull @Min(1) Integer focusMinutes,
        @NotNull @Min(0) Integer restMinutes,
        @NotNull Boolean researchAdviceEnabled) {
    }

    public record ScheduleTemplateSlotVO(
        @NotNull String startTime,
        @NotNull String endTime,
        @NotNull Boolean crossesMidnight,
        @NotNull @Valid ActivityTagRefVO activityTag,
        @NotNull Boolean fixedOccupied,
        @NotNull Boolean allocatable) {
    }

    public record ScheduleTemplateVO(
        @NotNull List<@Valid ScheduleTemplateSlotVO> baseSlots) {
    }

    public record TagMinutesVO(
        @NotNull @Valid ActivityTagRefVO activityTag,
        @NotNull @Min(0) Integer minutes) {
    }
}
