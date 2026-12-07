package com.planloom.stats.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.stats.model.enums.StatsEnums.StatsCategoryKind;
import com.planloom.stats.model.enums.StatsEnums.StatsDimension;
import com.planloom.stats.model.enums.StatsEnums.StatsFilterKind;
import com.planloom.stats.model.enums.StatsEnums.StatsPeriod;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record StatsVO(StatsPeriod period, StatsDimension dimension, LocalDate currentBusinessDate, StatsRangeVO range,
    StatsFilterVO filter, StatsMeasuresVO measures, List<StatsBucketVO> buckets, long recordedBucketCount,
    @JsonInclude(ALWAYS) StatsPeakVO peakBucket, StatsTrendVO trend, StatsBreakdownVO breakdown,
    @JsonInclude(ALWAYS) StatsRunningSegmentVO runningSegment) {

    public record StatsRangeVO(LocalDate startDate, LocalDate endDate, LocalDate asOfDate, boolean complete) {
    }

    public record StatsFilterVO(StatsFilterKind kind, @JsonInclude(ALWAYS) PreviewRefVO ref) {
    }

    public record StatsMeasuresVO(long totalActualSeconds, long plannedActualSeconds, long unplannedActualSeconds,
        @JsonInclude(ALWAYS) Long plannedMinutes, @JsonInclude(ALWAYS) Long plannedDeltaSeconds,
        @JsonInclude(ALWAYS) Integer plannedActualShareBasisPoints, long recordedSegmentCount, long recordedDateCount,
        @JsonInclude(ALWAYS) Long recordedDailyAverageSeconds, long confirmedTaskCount) {
    }

    public record StatsBucketVO(LocalDate businessDate, Instant startAt, Instant endAt, boolean beyondAsOf,
        @JsonInclude(ALWAYS) Long actualSeconds, @JsonInclude(ALWAYS) Long plannedActualSeconds,
        @JsonInclude(ALWAYS) Long unplannedActualSeconds, @JsonInclude(ALWAYS) Long plannedMinutes) {
    }

    public record StatsPeakVO(LocalDate startDate, Instant startAt, long actualSeconds) {
    }

    public record StatsTrendPointVO(LocalDate startDate, LocalDate endDate, boolean complete,
        @JsonInclude(ALWAYS) Long actualSeconds, @JsonInclude(ALWAYS) Long plannedMinutes) {
    }

    public record StatsTrendVO(List<StatsTrendPointVO> points, @JsonInclude(ALWAYS) Long completeAverageSeconds,
        long completeRecordedCount, @JsonInclude(ALWAYS) StatsPeakVO peak) {
    }

    public record StatsCategoryVO(StatsCategoryKind kind, @JsonInclude(ALWAYS) PreviewRefVO ref,
        @JsonInclude(ALWAYS) String colorKey) {
    }

    public record StatsBreakdownItemVO(StatsCategoryVO category, long actualSeconds, long plannedActualSeconds,
        long unplannedActualSeconds, @JsonInclude(ALWAYS) Integer shareBasisPoints,
        @JsonInclude(ALWAYS) Integer distributionBasisPoints) {
    }

    public record StatsBreakdownVO(long totalActualSeconds, long plannedActualSeconds, long unplannedActualSeconds,
        long overlapSeconds, List<StatsBreakdownItemVO> items) {
    }

    public record StatsRunningSegmentVO(Instant startedAt, LocalDate businessDate) {
    }
}
