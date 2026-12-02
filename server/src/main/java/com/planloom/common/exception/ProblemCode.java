package com.planloom.common.exception;

/**
 * 客户端用于分类处理的错误码。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum ProblemCode {
    /** 请求体不是合法的 JSON 或无法解析为要求的结构。 */
    MALFORMED_REQUEST,
    /** 请求字段或参数未通过校验。 */
    VALIDATION_FAILED,
    /** MCP 令牌未通过验证。 */
    MCP_TOKEN_INVALID,
    /** 已识别的调用渠道无权执行该操作。 */
    CHANNEL_FORBIDDEN,
    /** 请求来源、Host 或 CSRF 凭据未通过检查。 */
    REQUEST_REJECTED,
    /** 找不到指定的资源或操作。 */
    NOT_FOUND,
    /** 操作不支持请求使用的 HTTP 方法。 */
    METHOD_NOT_ALLOWED,
    /** 操作不支持请求体的媒体类型。 */
    UNSUPPORTED_MEDIA_TYPE,
    /** 请求基于旧版本，与资源的当前字段值冲突。 */
    VERSION_CONFLICT,
    /** 已有待确认变更阻止本次操作。 */
    PENDING_CHANGE_EXISTS,
    /** 该业务日期已有正式计划的发布记录。 */
    PLAN_ALREADY_PUBLISHED,
    /** 幂等键与已记录请求的渠道或指纹不一致。 */
    IDEMPOTENCY_KEY_REUSED,
    /** 引用的资源已被永久删除。 */
    RESOURCE_DELETED,
    /** 执行时段与现有有效时段重叠。 */
    SEGMENT_OVERLAP,
    /** 审核时的草稿身份、状态或版本已发生变化。 */
    DRAFT_CHANGED,
    /** 本地服务或规划空间数据库不可用。 */
    SERVICE_UNAVAILABLE,
    /** Web 请求基于另一个本地服务进程，未执行操作。 */
    SERVICE_PROCESS_CHANGED,
    /** MCP 进程无法核实写入是否已经生效。 */
    RESULT_UNVERIFIED,
    /** 服务内部异常阻止请求完成。 */
    INTERNAL_ERROR,
    /** 草稿已超过允许发布的业务时间。 */
    DRAFT_EXPIRED,
    /** 草稿仍存在阻止发布的排程冲突。 */
    SCHEDULING_CONFLICTS_UNRESOLVED,
    /** 业务日期缺少有效作息配置。 */
    SCHEDULE_NOT_CONFIGURED,
    /** 业务日期尚无正式计划。 */
    NO_FORMAL_PLAN,
    /** 业务日期的计划层已冻结。 */
    PLAN_LAYER_FROZEN,
    /** 计划项不属于当前正式计划版本。 */
    PLAN_ITEM_NOT_IN_CURRENT_PLAN,
    /** 计划项已有执行事实，阻止本次变更。 */
    PLAN_ITEM_HAS_EXECUTION_FACTS,
    /** 计划项首次执行后锁定原定时段。 */
    PLAN_ITEM_TIME_RANGE_LOCKED,
    /** 已有计时正在运行。 */
    TIMER_RUNNING,
    /** 正在运行的计时与请求确认的计时不一致。 */
    RUNNING_TIMER_CHANGED,
    /** 提交的执行状态与执行事实不一致。 */
    EXECUTION_STATUS_INCONSISTENT,
    /** 计划项须先确认恢复执行，才能开始计时。 */
    EXECUTION_NOT_RESUMED,
    /** 普通任务仍有尚未完成的直接前置任务，当前无法开始执行。 */
    EXECUTION_DEPENDENCY_UNMET,
    /** 记录已作废，当前操作要求记录有效。 */
    RECORD_VOIDED,
    /** 记录仍然有效，当前操作要求记录已作废。 */
    RECORD_NOT_VOIDED,
    /** 活动关联复习达标记录，阻止当前操作。 */
    ACTIVITY_HAS_REVIEW_PASS,
    /** 请求的处置意愿仅适用于关联任务的条目。 */
    DISPOSITION_REQUIRES_TASK,
    /** 条目已有快速反馈。 */
    QUICK_FEEDBACK_EXISTS,
    /** 快速反馈不能与请求中的其他操作同时提交。 */
    QUICK_FEEDBACK_EXCLUSIVE,
    /** 该业务日期的复盘已经确认。 */
    DAY_REVIEW_ALREADY_CONFIRMED,
    /** 任务在本次操作的读取依据之后已发生变化。 */
    TASK_CHANGED,
    /** 指定业务日期尚未开放所请求的操作。 */
    DATE_NOT_OPEN,
    /** 本次变更会产生排程冲突。 */
    SCHEDULING_CONFLICTS,
    /** 计划项与固定占用时段重叠。 */
    FIXED_OCCUPATION_OVERLAP,
    /** 任务当前不符合可排程条件。 */
    TASK_NOT_SCHEDULABLE,
    /** 所选活动标签不可用。 */
    ACTIVITY_TAG_UNAVAILABLE,
    /** 引用的对象不存在或不满足业务要求。 */
    REFERENCE_INVALID,
    /** 本地时间不存在，或显式偏移在相应业务时区无效。 */
    INVALID_LOCAL_TIME,
    /** 开始和结束时刻未形成有效时间区间。 */
    INVALID_TIME_RANGE,
    /** 开始时刻不在指定业务日期的区间内。 */
    START_OUTSIDE_BUSINESS_DATE,
    /** 该记录尚未关联任务。 */
    NOT_LINKED_TO_TASK,
    /** 字段不适用于当前条目类型或状态。 */
    FIELD_NOT_APPLICABLE,
    /** 任务当前不满足完成条件。 */
    TASK_NOT_COMPLETABLE,
    /** 预览所依据的状态已发生变化，需要重新预览。 */
    PREVIEW_OUTDATED,
    /** 本次调整需要走重大路线变更流程。 */
    ROUTE_CHANGE_REQUIRED,
    /** 当前状态不允许请求的状态转换。 */
    INVALID_STATUS_TRANSITION,
    /** 当前操作无权修改受保护的字段。 */
    FIELD_LOCKED,
    /** 目标当前状态与所请求的变更冲突。 */
    GOAL_STATUS_CONFLICT,
    /** 已提交的成果证明不足以支持本次操作。 */
    EVIDENCE_INCOMPLETE,
    /** 已有引用或其他约束阻止永久删除。 */
    DELETION_BLOCKED,
    /** 待确认变更已经处理。 */
    PENDING_CHANGE_RESOLVED,
    /** 请求会使依赖图或层级关系无效。 */
    GRAPH_INVALID,
    /** 指定任务归属或历史归属无效。 */
    ATTRIBUTION_INVALID,
    /** 用作成果证明的任务尚未完成。 */
    EVIDENCE_TASK_NOT_COMPLETED,
    /** 延期操作不能与请求中的其他变更一并提交。 */
    POSTPONE_NOT_COMBINABLE,
    /** 业务日期已有作息例外。 */
    SCHEDULE_EXCEPTION_EXISTS,
    /** 活动标签仍被周模板或作息例外引用，不能停用。 */
    ACTIVITY_TAG_IN_USE,
    /** 活动标签名称已被占用。 */
    ACTIVITY_TAG_NAME_TAKEN,
    /** 复习序列当前未启用。 */
    REVIEW_SEQUENCE_NOT_ACTIVE,
    /** 指定轮次不是当前待复习轮次。 */
    REVIEW_ROUND_NOT_CURRENT,
    /** 指定轮次已记录达标。 */
    REVIEW_ROUND_ALREADY_PASSED,
    /** 指定轮次尚无有效达标记录。 */
    REVIEW_ROUND_NOT_PASSED,
    /** 已有后续轮次达标，阻止撤销当前轮次。 */
    LATER_ROUND_PASSED,
    /** 作息时段未完整且无重叠地覆盖所需区间。 */
    SCHEDULE_COVERAGE_INVALID,
    /** 规则适用范围不符合业务约束。 */
    RULE_SCOPE_INVALID,
    /** 复习轮次尚未到期。 */
    REVIEW_NOT_DUE,
    /** 请求不符合复习轮次先后顺序。 */
    REVIEW_ROUND_ORDER,
    /** 规划空间新位置或删除确认无效。 */
    PLANNING_SPACE_LOCATION_INVALID,
    PLANNING_SPACE_RELOCATION_CHANGED,
    /** 业务日期设置与当前配置相同，也没有可取消的待生效配置。 */
    NO_CHANGE,
    /** 调整业务日期设置会使所列日期的作息例外失效。 */
    SCHEDULE_EXCEPTION_INVALID,
    /** 业务日区间无法合法衔接，或本次保存会改动已固化区间。 */
    INVALID_INTERVAL,
    /** 启动方式在确认前已发生变化。 */
    LAUNCH_MODE_CHANGED,
    /** 未能更新本地服务启动方式。 */
    LAUNCH_MODE_UPDATE_FAILED,
    /** 当前服务无法准备重启。 */
    SERVICE_RESTART_FAILED,
    /** 集成安装目录格式无效。 */
    INTEGRATION_DIRECTORY_INVALID,
    /** 集成安装目录不存在或不是目录。 */
    INTEGRATION_DIRECTORY_NOT_FOUND,
    /** 集成安装目录或写入位置不可访问。 */
    INTEGRATION_DIRECTORY_NOT_WRITABLE,
    /** 集成安装目录或写入位置落入受保护范围。 */
    INTEGRATION_DIRECTORY_FORBIDDEN,
    /** 已有集成安装任务正在处理。 */
    INTEGRATION_INSTALL_IN_PROGRESS,
    /** 当前环境没有可用的集成安装器。 */
    INTEGRATION_INSTALLER_UNAVAILABLE
}
