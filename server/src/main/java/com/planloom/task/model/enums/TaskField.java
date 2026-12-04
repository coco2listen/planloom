package com.planloom.task.model.enums;

import java.util.Arrays;
import java.util.List;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * 任务详情字段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@RequiredArgsConstructor
public enum TaskField {
    /** 名称。 */
    NAME("name"),

    /** 类型。 */
    ACTIVITY_TAG("activityTag"),

    /** 说明。 */
    DESCRIPTION("description"),

    /** 优先级。 */
    PRIORITY("priority"),

    /** 期限。 */
    DUE_DATE("dueDate"),

    /** 预计耗时。 */
    ESTIMATED_MINUTES("estimatedMinutes"),

    /** 完成标准。 */
    COMPLETION_CRITERIA("completionCriteria"),

    /** 执行范围。 */
    EXECUTION_SCOPE("executionScope"),

    /** 正在等待的外部回复或事件。 */
    WAITING_FOR("waitingFor"),

    /** 资料。 */
    MATERIALS("materials"),

    /** 步骤。 */
    STEPS("steps"),

    /** 需要复习。 */
    NEEDS_REVIEW("needsReview");

    /** 审计和请求校验使用的字段名。 */
    private final String editName;

    /**
     * 读取当前状态锁定的字段。
     *
     * @param status 任务状态
     * @return 维持契约顺序的锁定字段
     */
    public static List<TaskField> lockedAt(TaskStatus status) {
        return Arrays.stream(values()).filter(field -> field.locked(status)).toList();
    }

    private boolean locked(TaskStatus status) {
        return switch (this) {
            case COMPLETION_CRITERIA, EXECUTION_SCOPE, MATERIALS, STEPS ->
                status == TaskStatus.CANCELLED || status == TaskStatus.COMPLETED;
            case NEEDS_REVIEW -> status == TaskStatus.COMPLETED;
            default -> false;
        };
    }
}
