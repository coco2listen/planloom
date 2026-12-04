package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.model.enums.PlanWorkIntent;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.repetition.model.vo.ReviewRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 正式计划指定版本中的计划项完整内容。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanVersionItemVO(
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull @Valid PlanItemKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @NotNull @Valid TimeRange timeRange,
    @NotNull String title,
    @Valid TaskRefVO task,
    @Valid ReviewRefVO review,
    @JsonInclude(JsonInclude.Include.ALWAYS) String aiReason,
    PlanWorkIntent workIntent,
    @Valid DelayedRestVO delayedRest) {
}
