package com.planloom.goal.model.dto;

import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

public record GoalListQueryDTO(
    String q, Set<Status> statuses, Set<Priority> priorities, Deadline deadline, LocalDate deadlineFrom,
    LocalDate deadlineTo, boolean includeArchived, boolean includeDependencyBlockers, Sort sort) {
    public enum StatusFilter {
        ACTIVE,

        PAUSED,

        COMPLETED,

        CANCELLED,

        ALL
    }

    public enum Deadline {
        OVERDUE,

        DUE_WITHIN_7_DAYS,

        NONE,

        RANGE
    }

    public enum Sort {
        PRIORITY,

        DEADLINE,

        UPDATED_AT,

        CREATED_AT,

        INVESTMENT,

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
