package com.planloom.stats.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.stats.mapper.StatsMapper;
import com.planloom.stats.mapper.StatsMapper.CategoryRow;
import com.planloom.stats.mapper.StatsMapper.GoalRow;
import com.planloom.stats.mapper.StatsMapper.PlanTagRow;
import com.planloom.stats.mapper.StatsMapper.PlannedRow;
import com.planloom.stats.mapper.StatsMapper.SegmentRow;
import com.planloom.stats.mapper.StatsMapper.VersionRow;
import com.planloom.stats.model.dto.StatsQueryDTO;
import com.planloom.stats.model.enums.StatsDimension;
import com.planloom.stats.model.enums.StatsPeriod;
import com.planloom.stats.model.vo.StatsVO;
import com.planloom.stats.model.vo.StatsVO.StatsBreakdownItemVO;
import com.planloom.stats.model.vo.StatsVO.StatsBreakdownVO;
import com.planloom.stats.model.vo.StatsVO.StatsBucketVO;
import com.planloom.stats.model.enums.StatsCategoryKind;
import com.planloom.stats.model.vo.StatsVO.StatsCategoryVO;
import com.planloom.stats.model.enums.StatsFilterKind;
import com.planloom.stats.model.vo.StatsVO.StatsFilterVO;
import com.planloom.stats.model.vo.StatsVO.StatsMeasuresVO;
import com.planloom.stats.model.vo.StatsVO.StatsPeakVO;
import com.planloom.stats.model.vo.StatsVO.StatsRangeVO;
import com.planloom.stats.model.vo.StatsVO.StatsRunningSegmentVO;
import com.planloom.stats.model.vo.StatsVO.StatsTrendPointVO;
import com.planloom.stats.model.vo.StatsVO.StatsTrendVO;
import com.planloom.stats.service.StatsService;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.enums.TaskStatus;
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
import java.util.HashMap;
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

/**
 * 依据已固化的计划版本、执行时段和历史归属实时聚合统计。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StatsServiceImpl implements StatsService {
    /** 日视图按本地钟面每四小时分桶。 */
    private static final int BUCKET_HOURS = 4;
    /** 单秒的毫秒数。 */
    private static final long MILLIS_PER_SECOND = 1_000L;
    /** 单分钟的秒数。 */
    private static final long SECONDS_PER_MINUTE = 60L;
    /** 单分钟的毫秒数。 */
    private static final long MILLIS_PER_MINUTE = SECONDS_PER_MINUTE * MILLIS_PER_SECOND;
    /** 完整比例的基点数。 */
    private static final long BASIS_POINTS = 10_000L;
    /** 日视图的趋势周期数。 */
    private static final int DAY_WINDOW = 14;
    /** 周视图的趋势周期数。 */
    private static final int WEEK_WINDOW = 8;
    /** 月视图的趋势周期数。 */
    private static final int MONTH_WINDOW = 6;

    private final StatsMapper mapper;
    private final TaskMapper tasks;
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
        Facts facts = read(first, range.asOfDate(), query.dimension());
        Map<LocalDate, Day> businessDays =
            days.days(Set.copyOf(first.datesUntil(range.endDate().plusDays(1)).toList()));
        List<StatsBucketVO> buckets = buckets(facts, range, businessDays, query.period(), scope);
        Summed measures = sum(facts, range, scope);
        Totals actual = measures.actual();
        Long delta = measures.plannedMinutes() == null ? null
            : actual.plannedSeconds() - measures.plannedMinutes() * SECONDS_PER_MINUTE;
        long totalActualSeconds = actual.seconds();
        Integer plannedActualShare = totalActualSeconds == 0 ? null : ratio(actual.plannedMillis, actual.millis());
        StatsMeasuresVO view =
            new StatsMeasuresVO(totalActualSeconds, actual.plannedSeconds(), actual.unplannedSeconds(),
                measures.plannedMinutes(), delta, plannedActualShare, actual.count, measures.recordedDates(),
                average(actual.millis(), measures.recordedDates()), confirmedTasks(range, scope));
        StatsPeakVO peak = buckets.stream().filter(bucket -> bucket.actualSeconds() != null)
            .max(Comparator.comparingLong(StatsBucketVO::actualSeconds).thenComparing(
                StatsBucketVO::startAt, Comparator.reverseOrder()))
            .map(bucket -> new StatsPeakVO(bucket.businessDate(), bucket.startAt(), bucket.actualSeconds()))
            .orElse(null);
        long recordedBuckets = buckets.stream().filter(bucket -> bucket.actualSeconds() != null).count();
        StatsRunningSegmentVO timer = facts.running().stream()
            .filter(segment -> !LocalDate.parse(segment.businessDate()).isBefore(range.startDate()))
            .findFirst()
            .map(segment -> new StatsRunningSegmentVO(Instant.ofEpochMilli(segment.startedAt()),
                LocalDate.parse(segment.businessDate())))
            .orElse(null);
        return new StatsVO(query.period(), query.dimension(), today, range, scope.filter(), view, buckets,
            recordedBuckets, peak, trend(facts, periods, businessDays, scope),
            breakdown(facts, range, query.dimension()),
            timer);
    }

    private Facts read(LocalDate from, LocalDate to, StatsDimension dimension) {
        String first = from.toString();
        String last = to.toString();
        List<VersionRow> versions = mapper.versions(first, last);
        List<Long> versionIds = versions.stream().map(VersionRow::id).toList();
        List<PlannedRow> planned = versionIds.isEmpty() ? List.of() : mapper.planned(versionIds);
        List<SegmentRow> segments = mapper.segments(first, last);
        boolean goals = dimension == StatsDimension.GOAL;
        Map<Long, Set<Long>> planGoals =
            goals && !versionIds.isEmpty() ? groupGoals(mapper.planGoals(versionIds)) : Map.of();
        Map<Long, Set<Long>> segmentGoals = goals && !segments.isEmpty() ? groupGoals(mapper.segmentGoals(first, last))
            : Map.of();
        Map<Long, Long> planTags = goals ? Map.of() : planTags(planned, segments);
        return new Facts(
            versions.stream().map(row -> LocalDate.parse(row.businessDate())).collect(Collectors.toSet()),
            planned.stream().collect(Collectors.groupingBy(row -> LocalDate.parse(row.businessDate()))),
            segments.stream().filter(row -> row.endedAt() != null)
                .collect(Collectors.groupingBy(row -> LocalDate.parse(row.businessDate()))),
            segments.stream().filter(row -> row.endedAt() == null).toList(),
            planGoals, segmentGoals, planTags);
    }

    private Map<Long, Long> planTags(List<PlannedRow> planned, List<SegmentRow> segments) {
        Map<Long, Long> tags = planned.stream().collect(Collectors.toMap(PlannedRow::id, PlannedRow::tagId));
        Set<Long> unknown = segments.stream().map(SegmentRow::planItemId).filter(Objects::nonNull)
            .filter(id -> !tags.containsKey(id)).collect(Collectors.toSet());
        if (!unknown.isEmpty()) {
            for (PlanTagRow row : mapper.latestPlanTags(unknown)) {
                tags.put(row.itemId(), row.tagId());
            }
        }
        return tags;
    }

    private static Map<Long, Set<Long>> groupGoals(List<GoalRow> rows) {
        return rows.stream().collect(Collectors.groupingBy(GoalRow::ownerId,
            Collectors.mapping(GoalRow::goalId, Collectors.toSet())));
    }

    private Scope scope(StatsQueryDTO query) {
        String raw = query.filter();
        if (StatsFilterKind.ALL.name().equals(raw)) {
            return new Scope(query.dimension(), new StatsFilterVO(StatsFilterKind.ALL, null), null);
        }
        if (StatsFilterKind.UNASSIGNED.name().equals(raw)) {
            return new Scope(query.dimension(), new StatsFilterVO(StatsFilterKind.UNASSIGNED, null), null);
        }
        try {
            long id = Long.parseLong(raw);
            List<CategoryRow> referenced =
                query.dimension() == StatsDimension.GOAL ? mapper.goals(Set.of(id)) : mapper.tags(Set.of(id));
            if (!referenced.isEmpty()) {
                return new Scope(query.dimension(),
                    new StatsFilterVO(StatsFilterKind.OBJECT, reference(referenced.getFirst(), query.dimension())), id);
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
        RefTargetType type = dimension == StatsDimension.GOAL ? RefTargetType.GOAL : RefTargetType.ACTIVITY_TAG;
        return new PreviewRefVO(type, Long.toString(row.id()), row.name(), row.deleted());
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

    private static List<StatsBucketVO> buckets(Facts facts, StatsRangeVO range, Map<LocalDate, Day> days,
        StatsPeriod period, Scope scope) {
        List<StatsBucketVO> result = new ArrayList<>();
        for (LocalDate date : range.startDate().datesUntil(range.endDate().plusDays(1)).toList()) {
            Day day = days.get(date);
            List<Instant> boundaries = period == StatsPeriod.DAY ? intervals(day) : List.of(day.start(), day.end());
            for (int index = 1; index < boundaries.size(); index++) {
                Instant start = boundaries.get(index - 1);
                Instant end = boundaries.get(index);
                boolean future = date.isAfter(range.asOfDate());
                Totals actual = actual(facts, date, start.toEpochMilli(), end.toEpochMilli(), scope);
                long planned = planned(facts, date, start.toEpochMilli(), end.toEpochMilli(), scope);
                result.add(new StatsBucketVO(date, start, end, future,
                    future || actual.count == 0 ? null : actual.seconds(),
                    future || actual.count == 0 ? null : actual.plannedSeconds(),
                    future || actual.count == 0 ? null : actual.unplannedSeconds(),
                    future || !facts.formalDates().contains(date) ? null : planned / MILLIS_PER_MINUTE));
            }
        }
        return result;
    }

    private static List<Instant> intervals(Day day) {
        List<Instant> points = new ArrayList<>();
        points.add(day.start());
        // 过渡日的实际起点可能来自旧日界。按实际起点的本地钟面推进，再截断于已确定的终点。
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

    private static Summed sum(Facts facts, StatsRangeVO range, Scope scope) {
        long minutes = 0;
        long recorded = 0;
        Totals totals = new Totals();
        boolean formal = false;
        for (LocalDate date : range.startDate().datesUntil(range.asOfDate().plusDays(1)).toList()) {
            Totals actual = actual(facts, date, Long.MIN_VALUE, Long.MAX_VALUE, scope);
            totals.merge(actual);
            if (actual.count != 0) {
                recorded++;
            }
            if (facts.formalDates().contains(date)) {
                formal = true;
                minutes += planned(facts, date, Long.MIN_VALUE, Long.MAX_VALUE, scope);
            }
        }
        return new Summed(totals, formal ? minutes / MILLIS_PER_MINUTE : null, recorded);
    }

    private long confirmedTasks(StatsRangeVO range, Scope scope) {
        if (scope.dimension() == StatsDimension.GOAL && scope.filter().kind() != StatsFilterKind.ALL) {
            return mapper.confirmedTasksByGoal(range.startDate(), range.asOfDate(), scope.id());
        }
        return tasks.selectCount(Wrappers.<Task>query().eq("status", TaskStatus.COMPLETED.name())
            .between("completed_business_date", range.startDate(), range.asOfDate())
            .eq(scope.id() != null, "activity_tag_id", scope.id()));
    }

    private static Totals actual(Facts facts, LocalDate date, long start, long end, Scope scope) {
        Totals actual = new Totals();
        for (SegmentRow row : facts.segments().getOrDefault(date, List.of())) {
            if (row.startedAt() >= start && row.startedAt() < end
                && scope.matches(facts.segmentGoals().getOrDefault(row.id(), Set.of()), facts.tag(row))) {
                actual.add(row);
            }
        }
        return actual;
    }

    private static long planned(Facts facts, LocalDate date, long start, long end, Scope scope) {
        return facts.planned().getOrDefault(date, List.of()).stream()
            .filter(row -> row.startAt() >= start && row.startAt() < end
                && scope.matches(facts.planGoals().getOrDefault(row.id(), Set.of()), row.tagId()))
            .mapToLong(row -> row.endAt() - row.startAt()).sum();
    }

    private static StatsTrendVO trend(Facts facts, List<StatsRangeVO> periods, Map<LocalDate, Day> days, Scope scope) {
        List<StatsTrendPointVO> points = new ArrayList<>(periods.size());
        long completeCount = 0;
        long completeMillis = 0;
        StatsPeakVO peak = null;
        long highest = Long.MIN_VALUE;
        for (StatsRangeVO range : periods) {
            Summed summed = sum(facts, range, scope);
            Totals actual = summed.actual();
            Long value = actual.count == 0 ? null : actual.seconds();
            points.add(new StatsTrendPointVO(range.startDate(), range.endDate(), range.complete(), value,
                summed.plannedMinutes()));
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

    private StatsBreakdownVO breakdown(Facts facts, StatsRangeVO range, StatsDimension dimension) {
        Map<Long, Totals> whole = HashMap.newHashMap(facts.segments().size());
        Totals total = new Totals();
        for (LocalDate date : range.startDate().datesUntil(range.asOfDate().plusDays(1)).toList()) {
            for (SegmentRow row : facts.segments().getOrDefault(date, List.of())) {
                total.add(row);
                if (dimension == StatsDimension.ACTIVITY_TAG) {
                    whole.computeIfAbsent(facts.tag(row), ignored -> new Totals()).add(row);
                } else {
                    Set<Long> memberships = facts.segmentGoals().getOrDefault(row.id(), Set.of());
                    if (memberships.isEmpty()) {
                        whole.computeIfAbsent(null, ignored -> new Totals()).add(row);
                    }
                    for (Long id : memberships) {
                        whole.computeIfAbsent(id, ignored -> new Totals()).add(row);
                    }
                }
            }
        }
        Set<Long> ids = whole.keySet().stream().filter(Objects::nonNull).collect(Collectors.toSet());
        List<CategoryRow> names =
            ids.isEmpty() ? List.of() : dimension == StatsDimension.GOAL ? mapper.goals(ids) : mapper.tags(ids);
        Map<Long, CategoryRow> references =
            names.stream().collect(Collectors.toMap(CategoryRow::id, Function.identity()));
        List<Map.Entry<Long, Totals>> ordered =
            whole.entrySet().stream().filter(entry -> entry.getValue().seconds() > 0)
                .sorted(
                    Comparator.<Map.Entry<Long, Totals>>comparingLong(entry -> entry.getValue().seconds()).reversed()
                        .thenComparing(Map.Entry::getKey, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        long distribution = ordered.stream().mapToLong(entry -> entry.getValue().millis()).sum();
        List<StatsBreakdownItemVO> entries = new ArrayList<>(ordered.size());
        for (Map.Entry<Long, Totals> entry : ordered) {
            Totals actual = entry.getValue();
            StatsCategoryVO category = category(entry.getKey(), references, dimension);
            entries.add(new StatsBreakdownItemVO(category, actual.seconds(), actual.plannedSeconds(),
                actual.unplannedSeconds(), ratio(actual.millis(), total.millis()),
                ratio(actual.millis(), distribution)));
        }
        long overlap = dimension == StatsDimension.ACTIVITY_TAG ? 0
            : Math.max(0, entries.stream().mapToLong(StatsBreakdownItemVO::actualSeconds).sum() - total.seconds());
        return new StatsBreakdownVO(total.seconds(), total.plannedSeconds(), total.unplannedSeconds(), overlap,
            entries);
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

    /** 汇总段按原始毫秒累加，最终转成响应要求的秒。 */
    private static final class Totals {
        private long plannedMillis;
        private long unplannedMillis;
        private long count;

        private void add(SegmentRow row) {
            long duration = row.endedAt() - row.startedAt();
            if (row.planItemId() == null) {
                unplannedMillis += duration;
            } else {
                plannedMillis += duration;
            }
            count++;
        }

        private void merge(Totals other) {
            plannedMillis += other.plannedMillis;
            unplannedMillis += other.unplannedMillis;
            count += other.count;
        }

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

    /** 同一读快照按归属业务日期整理的事实。 */
    private record Facts(Set<LocalDate> formalDates, Map<LocalDate, List<PlannedRow>> planned,
        Map<LocalDate, List<SegmentRow>> segments, List<SegmentRow> running, Map<Long, Set<Long>> planGoals,
        Map<Long, Set<Long>> segmentGoals, Map<Long, Long> planTags) {

        private Long tag(SegmentRow row) {
            return row.planItemId() == null ? row.tagId() : planTags.get(row.planItemId());
        }
    }

    /** 同一过滤范围内的计划时长、实际投入和有记录日期数。 */
    private record Summed(Totals actual, Long plannedMinutes, long recordedDates) {
    }

    /** 对同一批事实按当前维度匹配筛选。 */
    private record Scope(StatsDimension dimension, StatsFilterVO filter, Long id) {
        private boolean matches(Set<Long> goals, Long tag) {
            return switch (filter.kind()) {
                case ALL -> true;
                case UNASSIGNED -> goals.isEmpty();
                case OBJECT -> dimension == StatsDimension.GOAL ? goals.contains(id) : id.equals(tag);
            };
        }
    }
}
