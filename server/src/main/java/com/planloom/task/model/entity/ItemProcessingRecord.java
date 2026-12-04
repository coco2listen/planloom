package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import java.time.LocalDate;

/**
 * 用户确认的一次条目处理及其实际任务和日期。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ItemProcessingRecord(@TableId(type = IdType.INPUT) long id, long collectionId, long itemId, long taskId,
    String taskName,
    LocalDate businessDate, String result, long recordedAt) {
}
