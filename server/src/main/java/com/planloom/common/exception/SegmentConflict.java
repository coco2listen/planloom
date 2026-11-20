package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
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
        StateEnum state,
        OwnerTypeEnum ownerType,
        String ownerId,
        String ownerName,
        LocalDate businessDate,
        OffsetDateTime startedAt,
        OffsetDateTime endedAt) {

    /**
     * 冲突的执行时段是否仍在计时。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum StateEnum {
        /** 执行时段已有结束时刻。 */
        ENDED,
        /** 执行时段仍在计时。 */
        RUNNING
    }

    /**
     * 冲突的执行时段所归属的对象类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum OwnerTypeEnum {
        /** 执行时段归属于计划项。 */
        PLAN_ITEM,
        /** 执行时段归属于计划外活动。 */
        UNPLANNED_ACTIVITY
    }
}
