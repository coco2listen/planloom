package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 作息页所需的最新模板、日界、活动标签及设置。
 *
 * @author silas
 * @since 2026-11-21
 */
public record SchedulePageVO(
    @NotNull Boolean configured,
    @NotNull @Valid DayBoundaryVO dayBoundary,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ScheduleTemplateVO template,
    @NotNull List<@Valid ActivityTagVO> activityTags,
    @NotNull @Valid ScheduleSettingsVO settings,
    @NotNull @Valid RepetitionSettingsVO repetitionSettings) {
}
