package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.function.UnaryOperator;
import java.util.stream.Stream;

/**
 * 每条生命周期提议按业务类型显示一个预览字段。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record LifecycleProposalVO(@JsonSetter(nulls = Nulls.SET) GoalStatusImpactVO goalPause,
    @JsonSetter(nulls = Nulls.SET) GoalStatusImpactVO goalResume,
    @JsonSetter(nulls = Nulls.SET) GoalStatusImpactVO goalCancel,
    @JsonSetter(nulls = Nulls.SET) MilestoneStatusImpactVO milestonePause,
    @JsonSetter(nulls = Nulls.SET) MilestoneStatusImpactVO milestoneResume,
    @JsonSetter(nulls = Nulls.SET) MilestoneStatusImpactVO milestoneCancel) implements PendingChangePreviewVO {
    @Override
    public String previewBasis() {
        return Stream.of(goalPause, goalResume, goalCancel).filter(Objects::nonNull)
            .map(GoalStatusImpactVO::previewBasis).findFirst()
            .or(() -> Stream.of(milestonePause, milestoneResume, milestoneCancel).filter(Objects::nonNull)
                .map(MilestoneStatusImpactVO::previewBasis).findFirst())
            .orElseThrow();
    }

    /**
     * @param mapper 将引用转成持久化标识或当前显示名
     * @return 使用相同依据与影响范围的预览
     */
    public LifecycleProposalVO mapRefs(UnaryOperator<PreviewRefVO> mapper) {
        return new LifecycleProposalVO(goal(goalPause, mapper), goal(goalResume, mapper), goal(goalCancel, mapper),
            milestone(milestonePause, mapper), milestone(milestoneResume, mapper), milestone(milestoneCancel, mapper));
    }

    /**
     * @return 预览涉及的所有引用
     */
    public List<PreviewRefVO> references() {
        List<PreviewRefVO> refs = new ArrayList<>();
        mapRefs(ref -> {
            refs.add(ref);
            return ref;
        });
        return refs;
    }

    private static GoalStatusImpactVO goal(GoalStatusImpactVO preview, UnaryOperator<PreviewRefVO> mapper) {
        if (preview == null) {
            return null;
        }
        return new GoalStatusImpactVO(preview.previewBasis(), mapper.apply(preview.goal()), preview.fromStatus(),
            preview.toStatus(), refs(preview.activePhases(), mapper), refs(preview.openMilestones(), mapper),
            refs(preview.tasksLosingSchedulability(), mapper), refs(preview.tasksRegainingSchedulability(), mapper),
            preview.sharedTasksStillSchedulableCount(), refs(preview.pendingChangesToInvalidate(), mapper),
            refs(preview.sharedTasksStillSchedulable(), mapper),
            invalidations(preview.pendingChangeInvalidations(), mapper),
            refs(preview.readOnlyObjects(), mapper));
    }

    private static MilestoneStatusImpactVO milestone(MilestoneStatusImpactVO preview,
        UnaryOperator<PreviewRefVO> mapper) {
        if (preview == null) {
            return null;
        }
        return new MilestoneStatusImpactVO(preview.previewBasis(), mapper.apply(preview.milestone()),
            preview.fromStatus(),
            preview.toStatus(), refs(preview.tasksLosingSchedulability(), mapper),
            refs(preview.tasksRegainingSchedulability(), mapper), refs(preview.exitConditionsReferencing(), mapper),
            refs(preview.pendingChangesToInvalidate(), mapper), refs(preview.sharedTasksStillSchedulable(), mapper),
            invalidations(preview.pendingChangeInvalidations(), mapper));
    }

    private static List<PendingChangeInvalidationVO> invalidations(List<PendingChangeInvalidationVO> items,
        UnaryOperator<PreviewRefVO> mapper) {
        return items == null ? null : items.stream().map(row -> new PendingChangeInvalidationVO(row.pendingChangeId(),
            row.changeType(), mapper.apply(row.target()))).toList();
    }

    private static List<PreviewRefVO> refs(List<PreviewRefVO> refs, UnaryOperator<PreviewRefVO> mapper) {
        return refs == null ? null : refs.stream().map(mapper).toList();
    }
}
