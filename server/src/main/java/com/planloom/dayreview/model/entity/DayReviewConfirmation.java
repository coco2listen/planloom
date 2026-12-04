package com.planloom.dayreview.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 旧版永久保留的复盘确认及其审计来源。
 *
 * @author silas
 * @since 2026-12-04
 */
public record DayReviewConfirmation(@TableId(type = IdType.INPUT) String businessDate, long confirmedAt,
    long operationId) {
}
