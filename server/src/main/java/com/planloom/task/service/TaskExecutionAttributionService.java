package com.planloom.task.service;

import java.time.LocalDate;

/**
 * 在执行写事务中保存执行时段开始时的目标归属。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskExecutionAttributionService {
    /**
     * 按任务有效归属区间替换时段的物化目标，用于时段创建和开始时刻修订。
     *
     * @param segmentId 已写入的执行时段
     * @param taskId 对应任务，未关联时为 {@code null}
     * @param businessDate 时段开始所属的业务日期
     * @param startedAt 时段开始时间戳（毫秒）
     */
    public void materialize(long segmentId, Long taskId, LocalDate businessDate, long startedAt);
}
