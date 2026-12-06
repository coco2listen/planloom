package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import java.time.LocalDate;

public record ItemProcessingRecord(@TableId(type = IdType.INPUT) Long id, long itemId, Long taskId,
    String taskName,
    LocalDate businessDate, String result, long recordedAt) {
}
