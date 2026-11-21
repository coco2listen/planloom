package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import java.util.stream.Stream;

/**
 * 每条生命周期提议按业务类型显示一个预览字段。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record LifecycleProposalVO(GoalStatusImpactVO goalPause, GoalStatusImpactVO goalResume,
    GoalStatusImpactVO goalCancel, MilestoneStatusImpactVO milestonePause, MilestoneStatusImpactVO milestoneResume,
    MilestoneStatusImpactVO milestoneCancel) implements PendingChangePreviewVO {
    @Override
    public String previewBasis() {
        return Stream.of(goalPause, goalResume, goalCancel, milestonePause, milestoneResume, milestoneCancel)
            .filter(java.util.Objects::nonNull).findFirst().map(impact -> switch (impact) {
                case GoalStatusImpactVO goal -> goal.previewBasis();
                case MilestoneStatusImpactVO milestone -> milestone.previewBasis();
                default -> throw new IllegalStateException("未知的生命周期预览");
            }).orElseThrow();
    }
}
