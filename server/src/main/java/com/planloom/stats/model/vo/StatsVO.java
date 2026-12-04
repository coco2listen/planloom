package com.planloom.stats.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.stats.model.enums.StatsCategoryKind;
import com.planloom.stats.model.enums.StatsDimension;
import com.planloom.stats.model.enums.StatsFilterKind;
import com.planloom.stats.model.enums.StatsPeriod;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 同一统计周期的主要指标、分桶、跨周期趋势和全部分类。
 *
 * @author silas
 * @since 2026-11-21
 */
public record StatsVO(StatsPeriod period, StatsDimension dimension, LocalDate currentBusinessDate, StatsRangeVO range,
    StatsFilterVO filter, StatsMeasuresVO measures, List<StatsBucketVO> buckets, long recordedBucketCount,
    @JsonInclude(ALWAYS) StatsPeakVO peakBucket, StatsTrendVO trend, StatsBreakdownVO breakdown,
    @JsonInclude(ALWAYS) StatsRunningSegmentVO runningSegment) {

    /** 起止日期均含，asOfDate 为本周期统计时实际截断到的日期。 */
    public record StatsRangeVO(LocalDate startDate, LocalDate endDate, LocalDate asOfDate, boolean complete) {
    }

    /** 已应用筛选，具体对象包含当前名称。 */
    public record StatsFilterVO(StatsFilterKind kind, @JsonInclude(ALWAYS) PreviewRefVO ref) {
    }

    /** 筛选后的投入、正式计划预计时长及任务完成确认数量。 */
    public record StatsMeasuresVO(long totalActualSeconds, long plannedActualSeconds, long unplannedActualSeconds,
        @JsonInclude(ALWAYS) Long plannedMinutes, @JsonInclude(ALWAYS) Long plannedDeltaSeconds,
        @JsonInclude(ALWAYS) Integer plannedActualShareBasisPoints, long recordedSegmentCount, long recordedDateCount,
        @JsonInclude(ALWAYS) Long recordedDailyAverageSeconds, long confirmedTaskCount) {
    }

    /** 区间起点归桶，空口径保留缺失值。 */
    public record StatsBucketVO(LocalDate businessDate, Instant startAt, Instant endAt, boolean beyondAsOf,
        @JsonInclude(ALWAYS) Long actualSeconds, @JsonInclude(ALWAYS) Long plannedActualSeconds,
        @JsonInclude(ALWAYS) Long unplannedActualSeconds, @JsonInclude(ALWAYS) Long plannedMinutes) {
    }

    /** 实际投入最高的分桶或周期。 */
    public record StatsPeakVO(LocalDate startDate, Instant startAt, long actualSeconds) {
    }

    /** 完整或不完整统计周期的趋势点。 */
    public record StatsTrendPointVO(LocalDate startDate, LocalDate endDate, boolean complete,
        @JsonInclude(ALWAYS) Long actualSeconds, @JsonInclude(ALWAYS) Long plannedMinutes) {
    }

    /** 趋势及只按完整有记录周期计算的平均值。 */
    public record StatsTrendVO(List<StatsTrendPointVO> points, @JsonInclude(ALWAYS) Long completeAverageSeconds,
        long completeRecordedCount, @JsonInclude(ALWAYS) StatsPeakVO peak) {
    }

    /** 分类对象及其活动标签颜色令牌。 */
    public record StatsCategoryVO(StatsCategoryKind kind, @JsonInclude(ALWAYS) PreviewRefVO ref,
        @JsonInclude(ALWAYS) String colorKey) {
    }

    /** 分类的独立投入、真实份额和环形图比例。 */
    public record StatsBreakdownItemVO(StatsCategoryVO category, long actualSeconds, long plannedActualSeconds,
        long unplannedActualSeconds, @JsonInclude(ALWAYS) Integer shareBasisPoints,
        @JsonInclude(ALWAYS) Integer distributionBasisPoints) {
    }

    /** 与筛选无关的整维度分类结果，中心与计划内外构成按时段去重。 */
    public record StatsBreakdownVO(long totalActualSeconds, long plannedActualSeconds, long unplannedActualSeconds,
        long overlapSeconds, List<StatsBreakdownItemVO> items) {
    }

    /** 当前周期内未计入投入的运行中计时。 */
    public record StatsRunningSegmentVO(Instant startedAt, LocalDate businessDate) {
    }
}
