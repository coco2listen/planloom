package com.planloom.common.exception;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;

public record DeletionBlockerVO(Kind kind, long count, Long seconds, List<LocalDate> dates, List<PreviewRefVO> refs,
    List<TaskDependencyDeletionReferenceVO> taskDependencies) {
    public DeletionBlockerVO(Kind kind, long count, Long seconds, List<LocalDate> dates, List<PreviewRefVO> refs) {
        this(kind, count, seconds, dates, refs, null);
    }

    public record TaskDependencyDeletionReferenceVO(@NotNull PreviewRefVO task, @NotNull PreviewRefVO dependentTask) {
    }

    public enum Kind {
        EXECUTION_INVESTMENT,
        EXECUTION_RECORDS,
        PLAN_REFERENCES,
        SUBTASKS,
        EVIDENCE_REFERENCES,
        REVIEW_SEQUENCE,
        ATTRIBUTION_CORRECTIONS,
        ITEM_PROCESSING_RECORDS,
        COMPLETION_HISTORY,
        DEPENDENCY_REFERENCES,
        OUTCOME_EVIDENCE,
        PHASE_SWITCH_HISTORY,
        ACHIEVEMENT_HISTORY,
        TASK_ATTRIBUTIONS,
        EXIT_CONDITION_REFERENCES,
        EXTERNAL_TASK_DEPENDENCIES
    }
}
