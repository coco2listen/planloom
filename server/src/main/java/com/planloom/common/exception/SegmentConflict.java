package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 与请求冲突的执行时段及其归属。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"businessDate", "endedAt", "ownerId", "ownerName", "ownerType", "segmentId", "startedAt", "state"})
public record SegmentConflict(
    String segmentId,
    SegmentState state,
    SegmentOwnerType ownerType,
    String ownerId,
    String ownerName,
    LocalDate businessDate,
    OffsetDateTime startedAt,
    OffsetDateTime endedAt) {
}
