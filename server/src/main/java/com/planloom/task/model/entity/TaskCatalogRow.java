package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.enums.TaskStatus;
import java.time.LocalDate;

/**
 * 映射 task 表的只读列表投影，保留筛选、排序、父子关系和规划范围使用的属性。
 *
 * @author silas
 * @since 2026-12-01
 */
@TableName("task")
public record TaskCatalogRow(
    @TableId(type = IdType.INPUT) long id, Long parentId, String name, Long activityTagId, Priority priority,
    LocalDate dueDate, Integer estimatedMinutes, TaskStatus status, Long archivedAt, long updatedAt,
    String description, String executionScope, String completionCriteria) {
}
