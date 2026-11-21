package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import java.time.LocalDate;

/**
 * 按确认时序追加的任务历史归属更正。
 *
 * @author silas
 * @since 2026-11-20
 */
public record AttributionCorrection(@TableId(type = IdType.INPUT) long id, long taskId, LocalDate dateFrom,
    LocalDate dateTo, long fromGoalId, Long toGoalId, long operationId, long confirmedAt) {
}
