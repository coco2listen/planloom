package com.planloom.common.exception;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;

/**
 * 阻止永久删除的引用或验收历史。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DeletionBlockerVO(Kind kind, long count, Long seconds, List<LocalDate> dates, List<PreviewRefVO> refs,
    List<TaskDependencyDeletionReferenceVO> taskDependencies, List<DraftTaskDeletionReferenceVO> draftTaskReferences) {
    public DeletionBlockerVO(Kind kind, long count, Long seconds, List<LocalDate> dates, List<PreviewRefVO> refs) {
        this(kind, count, seconds, dates, refs, null, null);
    }

    /**
     * 外部任务对待删专属任务的强制依赖。
     *
     * @author silas
     * @since 2026-11-25
     */
    public record TaskDependencyDeletionReferenceVO(@NotNull PreviewRefVO task, @NotNull PreviewRefVO dependentTask) {
    }

    /**
     * 草稿引用的待删专属任务，未安排的任务没有计划项标识。
     *
     * @author silas
     * @since 2026-11-25
     */
    public record DraftTaskDeletionReferenceVO(@NotNull PreviewRefVO task,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String draftId, @NotNull LocalDate businessDate,
        @Pattern(regexp = "^[0-9]{1,19}$") String planItemId) {
    }

    /**
     * 阻断引用的类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Kind {
        /** 目标有已归属的执行时段。 */
        EXECUTION_INVESTMENT,
        /** 任务由执行事实引用。 */
        EXECUTION_RECORDS,
        /** 任务由正式计划或草稿快照引用。 */
        PLAN_OR_DRAFT_REFERENCES,
        /** 任务有子任务。 */
        SUBTASKS,
        /** 任务由成果证明引用。 */
        EVIDENCE_REFERENCES,
        /** 任务已有复习序列。 */
        REVIEW_SEQUENCE,
        /** 对象由历史归属更正引用。 */
        ATTRIBUTION_CORRECTIONS,
        /** 目标有完成或撤销完成历史。 */
        COMPLETION_HISTORY,
        /** 阶段所属结构仍由其他对象引用。 */
        DEPENDENCY_REFERENCES,
        /** 成果证明，包括撤回记录。 */
        OUTCOME_EVIDENCE,
        /** 已发生阶段切换。 */
        PHASE_SWITCH_HISTORY,
        /** 已发生里程碑验收。 */
        ACHIEVEMENT_HISTORY,
        /** 当前任务归属。 */
        TASK_ATTRIBUTIONS,
        /** 引用里程碑的退出条件。 */
        EXIT_CONDITION_REFERENCES,
        /** 未处理的提议。 */
        PENDING_CHANGES,
        /** 专属任务仍被删除范围外的任务强制依赖。 */
        EXTERNAL_TASK_DEPENDENCIES,
        /** 专属任务仍被未过期的待审核草稿引用。 */
        ACTIVE_DRAFT_REFERENCES
    }
}
