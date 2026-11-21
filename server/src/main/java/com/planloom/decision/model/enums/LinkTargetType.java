package com.planloom.decision.model.enums;

/**
 * 决策可以显式关联的对象类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum LinkTargetType {
    /** 目标。 */
    GOAL,
    /** 阶段。 */
    PHASE,
    /** 里程碑。 */
    MILESTONE,
    /** 任务。 */
    TASK,
    /** 规则。 */
    RULE
}
