package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.repetition.model.vo.ReviewRefVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 草稿某个历史修订中计划项的完整内容。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftRevisionItemVO(
    @NotNull @Valid ActivityTagRefVO activityTag,
    @JsonInclude(JsonInclude.Include.ALWAYS) String aiReason,
    @NotNull @Valid PlanItemKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @NotNull @Valid TimeRange timeRange,
    @NotNull String title,
    @Valid TaskRefVO task,
    @Valid ReviewRefVO review) {
}
