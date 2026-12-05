package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.OffsetDateTime;

public record DayReviewSummaryVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) Long plannedMinutes, long plannedActualSeconds,
    long unplannedActualSeconds,
    long totalActualSeconds, @JsonInclude(JsonInclude.Include.ALWAYS) Long reviewActualSeconds,
    long itemsWithRecords, long unplannedActivityCount, long unfinishedSegmentCount,
    @JsonInclude(JsonInclude.Include.ALWAYS) OffsetDateTime unfinishedSince) {
}
