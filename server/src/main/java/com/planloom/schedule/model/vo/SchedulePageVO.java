package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.schedule.model.enums.ScheduleAction;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 作息页面所需的模板、例外、标签及设置。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({
    "activityTags",
    "allowedActions",
    "blockedActions",
    "configured",
    "currentVersion",
    "dayBoundary",
    "exampleTemplate",
    "exampleUnavailableReason",
    "exceptions",
    "pendingVersion",
    "repetitionSettings",
    "selectedDay",
    "settings",
    "template"
})
public record SchedulePageVO(
    @NotNull Boolean configured,
    @NotNull @Valid DayBoundaryVO dayBoundary,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid WeekTemplateVersionVO currentVersion,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid WeekTemplateVersionVO pendingVersion,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid WeekTemplateVO template,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid WeekTemplateVO exampleTemplate,
    @JsonInclude(JsonInclude.Include.ALWAYS) String exampleUnavailableReason,
    @NotNull @Valid EffectiveScheduleDayVO selectedDay,
    @NotNull @Valid ScheduleExceptionsVO exceptions,
    @NotNull List<@Valid ActivityTagVO> activityTags,
    @NotNull @Valid ScheduleSettingsVO settings,
    @NotNull @Valid RepetitionSettingsVO repetitionSettings,
    @NotNull List<ScheduleAction> allowedActions,
    @NotNull List<@Valid ScheduleBlockedActionVO> blockedActions) {
}
