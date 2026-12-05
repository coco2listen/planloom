package com.planloom.stats.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.stats.mapper.StatsMapper;
import com.planloom.stats.mapper.StatsMapper.BreakdownRow;
import com.planloom.stats.mapper.StatsMapper.CategoryRow;
import com.planloom.stats.mapper.StatsMapper.RunningRow;
import com.planloom.stats.mapper.StatsMapper.Selection;
import com.planloom.stats.mapper.StatsMapper.Window;
import com.planloom.stats.mapper.StatsMapper.WindowRow;
import com.planloom.stats.model.dto.StatsQueryDTO;
import com.planloom.stats.model.enums.StatsCategoryKind;
import com.planloom.stats.model.enums.StatsDimension;
import com.planloom.stats.model.enums.StatsFilterKind;
import com.planloom.stats.model.enums.StatsPeriod;
import com.planloom.stats.model.vo.StatsVO;
import com.planloom.stats.model.vo.StatsVO.StatsBreakdownItemVO;
import com.planloom.stats.model.vo.StatsVO.StatsBreakdownVO;
import com.planloom.stats.model.vo.StatsVO.StatsBucketVO;
import com.planloom.stats.model.vo.StatsVO.StatsCategoryVO;
import com.planloom.stats.model.vo.StatsVO.StatsFilterVO;
import com.planloom.stats.model.vo.StatsVO.StatsMeasuresVO;
import com.planloom.stats.model.vo.StatsVO.StatsPeakVO;
import com.planloom.stats.model.vo.StatsVO.StatsRangeVO;
import com.planloom.stats.model.vo.StatsVO.StatsRunningSegmentVO;
import com.planloom.stats.model.vo.StatsVO.StatsTrendPointVO;
import com.planloom.stats.model.vo.StatsVO.StatsTrendVO;
import com.planloom.stats.service.StatsService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StatsServiceImpl implements StatsService {
    private static final int BUCKET_HOURS = 4;
    private static final long MILLIS_PER_SECOND = 1_000L;
    private static final long SECONDS_PER_MINUTE = 60L;
    private static final long MILLIS_PER_MINUTE = SECONDS_PER_MINUTE * MILLIS_PER_SECOND;
    private static final long BASIS_POINTS = 10_000L;
    private static final int DAY_WINDOW = 14;
    private static final int WEEK_WINDOW = 8;
    private static final int MONTH_WINDOW = 6;

    private final StatsMapper mapper;
    private final BusinessDayService days;
    private final Clock clock;

    @Override
    public StatsVO stats(StatsQueryDTO query) {
        LocalDate today = days.currentDate(clock.instant());
        return stats(query, today);
    }

    private StatsVO stats(StatsQueryDTO query, LocalDate today) {
        LocalDate anchor = Objects.requireNonNullElse(query.anchor(), today);
        if (anchor.isAfter(today)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "统计锚点不能晚于今天",
                problem -> problem.setFieldErrors(List.of(new FieldError("anchor", "业务日期在未来"))));
        }

        Scope scope = scope(query);
        List<StatsRangeVO> periods = periods(query.period(), anchor, today);
        StatsRangeVO range = periods.getLast();
        LocalDate first = periods.getFirst().startDate();
        Map<LocalDate, Day> businessDays =
            days.days(Set.copyOf(first.datesUntil(range.endDate().plusDays(1)).toList()));
        List<Bucket> intervals = buckets(range, businessDays, query.period());
        List<Window> windows = new ArrayList<>();
        for (StatsRangeVO period : periods) {
            windows.add(new Window(period.startDate(), period.asOfDate(), null, null));
        }
        for (Bucket interval : intervals) {
            if (!interval.future()) {
                windows.add(new Window(interval.date(), interval.date(), interval.start().toEpochMilli(),
                    interval.end().toEpochMilli()));
            }
        }
        List<WindowRow> measurements = mapper.aggregate(windows, scope.selection());
        List<WindowRow> periodMeasurements = measurements.subList(0, periods.size());
        List<StatsBucketVO> buckets = bucketViews(intervals, measurements.subList(periods.size(), measurements.size()));
        WindowRow overall = periodMeasurements.getLast();
        Actual actual = actual(overall);
        Long plannedMinutes = plannedMinutes(overall);
        Long delta = plannedMinutes == null ? null : actual.plannedSeconds() - plannedMinutes * SECONDS_PER_MINUTE;
        Integer plannedActualShare = actual.seconds() == 0 ? null : ratio(actual.plannedMillis(), actual.millis());
        long confirmed = mapper.confirmedTasks(range.startDate(), range.asOfDate(), scope.selection());
        StatsMeasuresVO view =
            new StatsMeasuresVO(actual.seconds(), actual.plannedSeconds(), actual.unplannedSeconds(), plannedMinutes,
                delta, plannedActualShare, overall.segmentCount(), overall.recordedDates(),
                average(actual.millis(), overall.recordedDates()), confirmed);
        StatsPeakVO peak = buckets.stream().filter(bucket -> bucket.actualSeconds() != null)
            .max(Comparator.comparingLong(StatsBucketVO::actualSeconds).thenComparing(
                StatsBucketVO::startAt, Comparator.reverseOrder()))
            .map(bucket -> new StatsPeakVO(bucket.businessDate(), bucket.startAt(), bucket.actualSeconds()))
            .orElse(null);
        long recordedBuckets = buckets.stream().filter(bucket -> bucket.actualSeconds() != null).count();
        RunningRow running = mapper.running(range.startDate(), range.asOfDate());
        StatsRunningSegmentVO timer = running == null ? null
            : new StatsRunningSegmentVO(Instant.ofEpochMilli(running.startedAt()), running.businessDate());
        return new StatsVO(query.period(), query.dimension(), today, range, scope.filter(), view, buckets,
            recordedBuckets, peak, trend(periodMeasurements, periods, businessDays),
            breakdown(range, query.dimension()), timer);
    }

    private Scope scope(StatsQueryDTO query) {
        String raw = query.filter();
        if (StatsFilterKind.ALL.name().equals(raw)) {
            return new Scope(new Selection(query.dimension(), StatsFilterKind.ALL, null), null);
        }
        if (StatsFilterKind.UNASSIGNED.name().equals(raw)) {
            return new Scope(new Selection(query.dimension(), StatsFilterKind.UNASSIGNED, null), null);
        }
        try {
            long id = Long.parseLong(raw);
            List<CategoryRow> referenced =
                mapper.categories(Set.of(id), query.dimension());
            if (!referenced.isEmpty()) {
                return new Scope(new Selection(query.dimension(), StatsFilterKind.OBJECT, id),
                    reference(referenced.getFirst(), query.dimension()));
            }
        } catch (NumberFormatException invalid) {
            throw invalidReference();
        }
        throw invalidReference();
    }

    private static BusinessException invalidReference() {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, "统计筛选引用无效",
            problem -> problem.setFieldErrors(List.of(new FieldError("filter", "不存在该维度的对象"))));
    }

    private static PreviewRefVO reference(CategoryRow row, StatsDimension dimension) {
        RefTargetType type = RefTargetType.valueOf(dimension.name());
        return new PreviewRefVO(type, Long.toString(row.id()), row.name(), false);
    }

    private static List<StatsRangeVO> periods(StatsPeriod period, LocalDate anchor, LocalDate today) {
        int count = switch (period) {
            case DAY -> DAY_WINDOW;
            case WEEK -> WEEK_WINDOW;
            case MONTH -> MONTH_WINDOW;
        };
        LocalDate start = switch (period) {
            case DAY -> anchor;
            case WEEK -> anchor.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> anchor.withDayOfMonth(1);
        };
        List<StatsRangeVO> window = new ArrayList<>(count);
        for (int offset = 1 - count; offset <= 0; offset++) {
            LocalDate startDate = shift(start, period, offset);
            LocalDate endDate = shift(startDate, period, 1).minusDays(1);
            window.add(new StatsRangeVO(startDate, endDate, endDate.isAfter(today) ? today : endDate,
                endDate.isBefore(today)));
        }
        return window;
    }

    private static LocalDate shift(LocalDate date, StatsPeriod period, int amount) {
        return switch (period) {
            case DAY -> date.plusDays(amount);
            case WEEK -> date.plusWeeks(amount);
            case MONTH -> date.plusMonths(amount);
        };
    }

    private static List<Bucket> buckets(StatsRangeVO range, Map<LocalDate, Day> days, StatsPeriod period) {
        List<Bucket> result = new ArrayList<>();
        for (LocalDate date : range.startDate().datesUntil(range.endDate().plusDays(1)).toList()) {
            Day day = days.get(date);
            List<Instant> boundaries = period == StatsPeriod.DAY ? intervals(day) : List.of(day.start(), day.end());
            for (int index = 1; index < boundaries.size(); index++) {
                result.add(new Bucket(date, boundaries.get(index - 1), boundaries.get(index),
                    date.isAfter(range.asOfDate())));
            }
        }
        return result;
    }

    private static List<StatsBucketVO> bucketViews(List<Bucket> buckets, List<WindowRow> measurements) {
        List<StatsBucketVO> result = new ArrayList<>(buckets.size());
        for (int index = 0; index < buckets.size(); index++) {
            Bucket bucket = buckets.get(index);
            if (bucket.future()) {
                result
                    .add(new StatsBucketVO(bucket.date(), bucket.start(), bucket.end(), true, null, null, null, null));
            } else {
                WindowRow row = measurements.get(index);
                Actual actual = actual(row);
                boolean recorded = row.segmentCount() != 0;
                result.add(new StatsBucketVO(bucket.date(), bucket.start(), bucket.end(), false,
                    recorded ? actual.seconds() : null, recorded ? actual.plannedSeconds() : null,
                    recorded ? actual.unplannedSeconds() : null, plannedMinutes(row)));
            }
        }
        return result;
    }

    private static List<Instant> intervals(Day day) {
        List<Instant> points = new ArrayList<>();
        points.add(day.start());
        LocalDateTime local = day.start().atZone(day.zone()).toLocalDateTime();
        for (LocalDateTime next = local.plusHours(BUCKET_HOURS);; next = next.plusHours(BUCKET_HOURS)) {
            Instant point = next.atZone(day.zone()).toInstant();
            if (!point.isBefore(day.end())) {
                break;
            }
            if (point.isAfter(points.getLast())) {
                points.add(point);
            }
        }
        points.add(day.end());
        return points;
    }

    private static StatsTrendVO trend(List<WindowRow> measurements, List<StatsRangeVO> periods,
        Map<LocalDate, Day> days) {
        List<StatsTrendPointVO> points = new ArrayList<>(periods.size());
        long completeCount = 0;
        long completeMillis = 0;
        StatsPeakVO peak = null;
        long highest = Long.MIN_VALUE;
        for (int index = 0; index < periods.size(); index++) {
            StatsRangeVO range = periods.get(index);
            WindowRow row = measurements.get(index);
            Actual actual = actual(row);
            Long value = row.segmentCount() == 0 ? null : actual.seconds();
            points.add(new StatsTrendPointVO(range.startDate(), range.endDate(), range.complete(), value,
                plannedMinutes(row)));
            if (range.complete() && value != null) {
                completeCount++;
                completeMillis += actual.millis();
            }
            if (value != null && value > highest) {
                highest = value;
                peak = new StatsPeakVO(range.startDate(), days.get(range.startDate()).start(), value);
            }
        }
        return new StatsTrendVO(points, average(completeMillis, completeCount), completeCount, peak);
    }

    private StatsBreakdownVO breakdown(StatsRangeVO range, StatsDimension dimension) {
        List<BreakdownRow> rows = mapper.breakdown(range.startDate(), range.asOfDate(), dimension);
        Actual total = new Actual(rows.stream().mapToLong(BreakdownRow::plannedActualMillis).sum(),
            rows.stream().mapToLong(BreakdownRow::unplannedActualMillis).sum());
        List<BreakdownRow> visible = rows.stream().filter(row -> actual(row).seconds() > 0).toList();
        Set<Long> ids = visible.stream().map(BreakdownRow::categoryId).filter(Objects::nonNull)
            .collect(Collectors.toSet());
        List<CategoryRow> names = ids.isEmpty() ? List.of() : mapper.categories(ids, dimension);
        Map<Long, CategoryRow> references =
            names.stream().collect(Collectors.toMap(CategoryRow::id, Function.identity()));
        long distribution = visible.stream().mapToLong(row -> actual(row).millis()).sum();
        List<StatsBreakdownItemVO> entries = new ArrayList<>(visible.size());
        for (BreakdownRow row : visible) {
            Actual actual = actual(row);
            StatsCategoryVO category = category(row.categoryId(), references, dimension);
            entries.add(new StatsBreakdownItemVO(category, actual.seconds(), actual.plannedSeconds(),
                actual.unplannedSeconds(), ratio(actual.millis(), total.millis()),
                ratio(actual.millis(), distribution)));
        }
        return new StatsBreakdownVO(total.seconds(), total.plannedSeconds(), total.unplannedSeconds(), 0, entries);
    }

    private static Actual actual(WindowRow row) {
        return new Actual(row.plannedActualMillis(), row.unplannedActualMillis());
    }

    private static Actual actual(BreakdownRow row) {
        return new Actual(row.plannedActualMillis(), row.unplannedActualMillis());
    }

    private static Long plannedMinutes(WindowRow row) {
        return row.plannedMillis() == null ? null : row.plannedMillis() / MILLIS_PER_MINUTE;
    }

    private static StatsCategoryVO category(Long id, Map<Long, CategoryRow> references, StatsDimension dimension) {
        if (id == null) {
            return new StatsCategoryVO(StatsCategoryKind.UNASSIGNED, null, null);
        }
        CategoryRow row = references.get(id);
        if (row == null) {
            throw new IllegalStateException("统计事实引用的分类记录不存在");
        }
        return new StatsCategoryVO(StatsCategoryKind.valueOf(dimension.name()), reference(row, dimension),
            row.colorKey());
    }

    private static Integer ratio(long amount, long total) {
        return total == 0 ? null : BigDecimal.valueOf(amount).multiply(BigDecimal.valueOf(BASIS_POINTS))
            .divide(BigDecimal.valueOf(total), 0, RoundingMode.HALF_UP).intValueExact();
    }

    private static Long average(long millis, long count) {
        return count == 0 ? null : BigDecimal.valueOf(millis).divide(
            BigDecimal.valueOf(count * MILLIS_PER_SECOND), 0, RoundingMode.HALF_UP).longValueExact();
    }

    private record Actual(long plannedMillis, long unplannedMillis) {
        private long millis() {
            return plannedMillis + unplannedMillis;
        }

        private long plannedSeconds() {
            return plannedMillis / MILLIS_PER_SECOND;
        }

        private long unplannedSeconds() {
            return unplannedMillis / MILLIS_PER_SECOND;
        }

        private long seconds() {
            return plannedSeconds() + unplannedSeconds();
        }
    }

    private record Bucket(LocalDate date, Instant start, Instant end, boolean future) {
    }

    private record Scope(Selection selection, PreviewRefVO reference) {
        private StatsFilterVO filter() {
            return new StatsFilterVO(selection.kind(), reference);
        }
    }
}
