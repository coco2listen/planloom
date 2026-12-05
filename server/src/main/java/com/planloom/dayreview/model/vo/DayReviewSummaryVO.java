package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.OffsetDateTime;

/**
 * 复盘的预计时长、三类实际投入与记录覆盖情况。
 *
 * @author silas
 * @since 2026-11-21
 */
public record DayReviewSummaryVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) Long plannedMinutes, long plannedActualSeconds,
    long unplannedActualSeconds,
    long totalActualSeconds, @JsonInclude(JsonInclude.Include.ALWAYS) Long reviewActualSeconds,
    long itemsWithRecords, long unplannedActivityCount, long unfinishedSegmentCount,
    @JsonInclude(JsonInclude.Include.ALWAYS) OffsetDateTime unfinishedSince) {
}
