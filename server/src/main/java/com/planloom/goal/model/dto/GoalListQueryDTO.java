package com.planloom.goal.model.dto;

import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/**
 * 目标列表各维度的筛选及排序。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GoalListQueryDTO(
    String q, Set<Status> statuses, Set<Priority> priorities, Deadline deadline, LocalDate deadlineFrom,
    LocalDate deadlineTo, boolean includeArchived, boolean includeDependencyBlockers, Sort sort) {
    /**
     * 列表允许筛选的目标状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum StatusFilter {
        /** 进行中。 */
        ACTIVE,

        /** 已暂停。 */
        PAUSED,

        /** 已完成。 */
        COMPLETED,

        /** 已取消。 */
        CANCELLED,

        /** 全部状态。 */
        ALL
    }

    /**
     * 截止日期筛选方式。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Deadline {
        /** 已逾期。 */
        OVERDUE,

        /** 七天内到期。 */
        DUE_WITHIN_7_DAYS,

        /** 无截止日期。 */
        NONE,

        /** 指定日期范围。 */
        RANGE
    }

    /**
     * 列表主排序字段。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Sort {
        /** 按优先级。 */
        PRIORITY,

        /** 按截止日期。 */
        DEADLINE,

        /** 按更新时间。 */
        UPDATED_AT,

        /** 按创建时间。 */
        CREATED_AT,

        /** 按投入。 */
        INVESTMENT,

        /** 按名称。 */
        NAME
    }

    public static Set<Status> statuses(List<StatusFilter> filter) {
        if (filter == null) {
            return Set.of(Status.ACTIVE, Status.PAUSED);
        }
        if (filter.equals(List.of(StatusFilter.ALL))) {
            return Set.of();
        }
        return filter.stream().map(value -> Status.valueOf(value.name())).collect(java.util.stream.Collectors.toSet());
    }
}
