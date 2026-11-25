package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Milestone;
import java.util.List;

/**
 * 暂停、恢复或取消里程碑所涉及的任务、退出条件和待确认变更。
 *
 * @author silas
 * @since 2026-11-20
 */
public record MilestoneStatusImpactVO(String previewBasis, PreviewRefVO milestone, Milestone.Status fromStatus,
    Milestone.Status toStatus, List<PreviewRefVO> tasksLosingSchedulability,
    List<PreviewRefVO> tasksRegainingSchedulability, List<PreviewRefVO> exitConditionsReferencing,
    List<PreviewRefVO> pendingChangesToInvalidate,
    @JsonSetter(nulls = Nulls.SET) @JsonInclude(JsonInclude.Include.NON_NULL) List<
        PreviewRefVO> sharedTasksStillSchedulable,
    @JsonSetter(nulls = Nulls.SET) @JsonInclude(JsonInclude.Include.NON_NULL) List<
        PendingChangeInvalidationVO> pendingChangeInvalidations) {
}
