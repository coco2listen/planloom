package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.DraftItemAction;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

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
    @NotNull String title) {
}
