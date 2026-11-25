package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal;
import java.util.List;

/**
 * 暂停、恢复或取消目标时，按当前完整归属路径计算的影响。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GoalStatusImpactVO(String previewBasis, PreviewRefVO goal, Goal.Status fromStatus,
    Goal.Status toStatus, List<PreviewRefVO> activePhases, List<PreviewRefVO> openMilestones,
    List<PreviewRefVO> tasksLosingSchedulability, List<PreviewRefVO> tasksRegainingSchedulability,
    long sharedTasksStillSchedulableCount, List<PreviewRefVO> pendingChangesToInvalidate,
    @JsonSetter(nulls = Nulls.SET) @JsonInclude(JsonInclude.Include.NON_NULL) List<
        PreviewRefVO> sharedTasksStillSchedulable,
    @JsonSetter(nulls = Nulls.SET) @JsonInclude(JsonInclude.Include.NON_NULL) List<
        PendingChangeInvalidationVO> pendingChangeInvalidations,
    @JsonSetter(nulls = Nulls.SET) @JsonInclude(JsonInclude.Include.NON_NULL) List<PreviewRefVO> readOnlyObjects) {
}
