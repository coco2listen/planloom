package com.planloom.repetition.model.vo;

import com.planloom.execution.model.enums.SegmentOwnerType;
import java.time.Instant;
import java.time.LocalDate;

/**
 * 一轮复习的有效已结束实际时段，跨范围覆盖时共用时段标识。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ReviewInvestmentVO(LocalDate businessDate, String segmentId, SegmentOwnerType ownerType, String ownerId,
    Instant startedAt, Instant endedAt) {
}
