package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import java.time.LocalDate;

public record Task(
    @TableId(type = IdType.INPUT) Long id, Long parentId, Long phaseId, String name, String description,
    Long activityTagId,
    Priority priority, LocalDate dueDate, Integer estimatedMinutes, String completionCriteria, String executionScope,
    String materials, String steps, boolean needsReview, TaskStatus status,
    LocalDate completedBusinessDate, Long archivedAt, long createdAt, long updatedAt,
    String waitingFor) {
    public boolean canComplete() {
        return archivedAt == null && (status == TaskStatus.TODO || status == TaskStatus.PAUSED);
    }
}
