package com.planloom.common.exception;

import java.util.List;

/**
 * 图约束错误的关系、原因及涉及的对象。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GraphViolation(Relation relation, Kind kind, List<String> path) {
    /**
     * 图中的关系类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Relation {
        /** 任务依赖。 */
        TASK_DEPENDENCY,

        /** 任务父子。 */
        TASK_PARENT,

        /** 阶段先后。 */
        PHASE_PRECEDENCE,

        /** 决策依赖。 */
        DECISION_DEPENDENCY
    }

    /**
     * 约束失败类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Kind {
        /** 成环。 */
        CYCLE,

        /** 祖先约束。 */
        ANCESTOR,

        /** 后代约束。 */
        DESCENDANT
    }
}
