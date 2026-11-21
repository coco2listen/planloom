package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 根任务当前目标归属。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskGoalLink(
    @TableId(type = IdType.INPUT) long id, long taskId, long goalId, Long phaseId, Long milestoneId, long version,
    long createdAt, long updatedAt) {
}
