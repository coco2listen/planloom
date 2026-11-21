package com.planloom.pendingchange.model.enums;

/**
 * 待确认重大变更的业务类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum PendingChangeType {
    /** 暂停目标。 */
    GOAL_PAUSE,

    /** 恢复目标。 */
    GOAL_RESUME,

    /** 取消目标。 */
    GOAL_CANCEL,

    /** 延期里程碑。 */
    MILESTONE_POSTPONE,

    /** 暂停里程碑。 */
    MILESTONE_PAUSE,

    /** 恢复里程碑。 */
    MILESTONE_RESUME,

    /** 取消里程碑。 */
    MILESTONE_CANCEL,

    /** 重大路线变更。 */
    ROUTE_CHANGE,

    /** 阶段切换。 */
    PHASE_SWITCH,

    /** 任务归属更正。 */
    TASK_ATTRIBUTION_CORRECTION,

    /** 新建规则。 */
    RULE_CREATE,

    /** 修改规则范围。 */
    RULE_SCOPE_CHANGE,

    /** 停用规则。 */
    RULE_DISABLE,

    /** 启用规则。 */
    RULE_ENABLE
}
