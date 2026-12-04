package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.enums.TaskStatus;
import java.time.LocalDate;

/**
 * 持久化的任务属性与状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record Task(
    @TableId(type = IdType.INPUT) long id, Long parentId, String name, String description, Long activityTagId,
    Priority priority, LocalDate dueDate, Integer estimatedMinutes, String completionCriteria, String executionScope,
    String materials, String steps, boolean needsReview, TaskStatus status, Long completedAt,
    LocalDate completedBusinessDate, Long archivedAt, long version, long createdAt, long updatedAt, Long deletedAt,
    String waitingFor) {
    /** @return 是否可确认此任务完成 */
    public boolean canComplete() {
        return deletedAt == null && archivedAt == null && (status == TaskStatus.TODO || status == TaskStatus.PAUSED);
    }
}
