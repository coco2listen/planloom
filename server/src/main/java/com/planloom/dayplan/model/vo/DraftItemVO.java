package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.DraftItemAction;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.repetition.model.vo.ReviewRefVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

/**
 * 草稿计划项的排程内容、AI 理由及审核差异。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftItemVO(
    @NotNull @Valid ActivityTagRefVO activityTag,
    List<@Valid DraftAdjudicationVO> adjudications,
    @JsonInclude(JsonInclude.Include.ALWAYS) String aiReason,
    @NotNull List<DraftItemAction> allowedActions,
    List<@Valid DraftItemChangeVO> changes,
    @NotNull @Valid PlanItemKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @NotNull @Min(0) Integer plannedMinutes,
    @NotNull @Valid TimeRange timeRange,
    @NotNull String title,
    @Valid TaskRefVO task,
    @Valid ReviewRefVO review) {
}
