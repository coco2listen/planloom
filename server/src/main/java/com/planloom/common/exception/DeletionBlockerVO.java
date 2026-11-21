package com.planloom.common.exception;

import java.time.LocalDate;
import java.util.List;

/**
 * 阻止永久删除的引用或验收历史。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DeletionBlockerVO(Kind kind, long count, Long seconds, List<LocalDate> dates, List<PreviewRefVO> refs) {
    /**
     * 阻断引用的类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Kind {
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
        PENDING_CHANGES
    }
}
