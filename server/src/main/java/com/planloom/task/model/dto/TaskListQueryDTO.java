package com.planloom.task.model.dto;

import com.planloom.goal.model.dto.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.enums.StartedFilter;
import com.planloom.task.model.enums.TaskSort;
import com.planloom.task.model.enums.TaskStatus;
import java.time.LocalDate;
import java.util.Set;

/**
 * 已经解析的任务筛选和排序。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskListQueryDTO(
    String q, Set<Long> goalIds, boolean includeIndependent, Set<Long> activityTagIds, Set<Priority> priorities,
    Deadline deadline, LocalDate deadlineFrom, LocalDate deadlineTo, Set<TaskStatus> statuses, StartedFilter started,
    boolean includeArchived, Boolean schedulable, TaskSort sort, boolean includeUnmetPredecessors,
    boolean includeScope) {
}
