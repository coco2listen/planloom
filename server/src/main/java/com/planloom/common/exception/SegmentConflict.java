package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentState;
import java.time.LocalDate;
import java.time.OffsetDateTime;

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
