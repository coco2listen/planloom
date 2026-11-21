package com.planloom.repetition.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import java.time.LocalDate;

/**
 * 基于一次任务完成确认的复习序列与五轮间隔。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ReviewSequence(
    @TableId(type = IdType.INPUT) long id, long taskId, ReviewSequenceStatus status, LocalDate baseBusinessDate,
    @TableField("interval_days_1") int intervalDays1, @TableField("interval_days_2") int intervalDays2,
    @TableField("interval_days_3") int intervalDays3, @TableField("interval_days_4") int intervalDays4,
    @TableField("interval_days_5") int intervalDays5,
    long version, long createdAt, long updatedAt) {
}
