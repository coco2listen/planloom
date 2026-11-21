package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 任务继承归属的前闭后开历史区间。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskGoalPeriod(
    @TableId(type = IdType.INPUT) long id, long taskId, long goalId, long validFromAt, Long validToAt) {
}
