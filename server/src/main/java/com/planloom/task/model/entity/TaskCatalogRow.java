package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import java.time.LocalDate;

@TableName("task")
public record TaskCatalogRow(
    @TableId(type = IdType.INPUT) Long id, Long parentId, String name, Long activityTagId, Priority priority,
    LocalDate dueDate, Integer estimatedMinutes, TaskStatus status, Long archivedAt, long updatedAt,
    String description, String executionScope, String completionCriteria) {
}
