package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/** 与请求冲突的执行时段及其归属。 */
@JsonPropertyOrder({"businessDate", "endedAt", "ownerId", "ownerName", "ownerType", "segmentId", "startedAt", "state"})
public record SegmentConflict(
        String segmentId,
        StateEnum state,
        OwnerTypeEnum ownerType,
        String ownerId,
        String ownerName,
        LocalDate businessDate,
        OffsetDateTime startedAt,
        OffsetDateTime endedAt) {

    public enum StateEnum {
        ENDED,
        RUNNING
    }

    public enum OwnerTypeEnum {
        PLAN_ITEM,
        UNPLANNED_ACTIVITY
    }
}
