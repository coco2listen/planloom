package com.planloom.execution.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.web.ListQueryParameters;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.PlanItemExecution;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierConfirmations;
import com.planloom.settings.mapper.BusinessDayMapper;
import com.planloom.settings.model.entity.BusinessDay;
import com.planloom.execution.mapper.TaskExecutionMapper;
import com.planloom.execution.mapper.TaskExecutionMapper.InvestmentRow;
import com.planloom.execution.mapper.TaskExecutionMapper.ActivityHistoryRow;
import com.planloom.execution.mapper.TaskExecutionMapper.ExecutionDispositionRow;

import com.planloom.execution.mapper.TaskExecutionMapper.PausedPlanItemRow;
import com.planloom.execution.mapper.TaskExecutionMapper.PlanSnapshotRow;

import com.planloom.task.model.dto.TaskExecutionFactSearchDTO;
import com.planloom.task.service.TaskExecutionReadService;
import com.planloom.execution.converter.QuickFeedbackConverter;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 在任务详情的读事务内批读执行来源，聚合子树及按日期分页的执行历史。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class TaskExecutionReadServiceImpl implements TaskExecutionReadService {
    /** 按业务日期和执行载体确定稳定的顺序，同日先列计划项。 */
    private static final Comparator<FactPosition> FACT_ORDER =
        Comparator.comparing(FactPosition::date).reversed().thenComparing(FactPosition::kind)
            .thenComparing(Comparator.comparingLong(FactPosition::id).reversed());

    /** 规划查询默认每页的执行载体数量。 */
    private static final int DEFAULT_SEARCH_LIMIT = 10;

    /** 当前规划查询游标格式。 */
    private static final String FACT_CURSOR_PREFIX = "f1";

    /** 游标包含格式、任务、业务日期、范围种类和载体标识。 */
    private static final int FACT_CURSOR_PARTS = 5;
    private final TaskExecutionMapper source;
    private final PlanItemMapper planItems;
    private final BusinessDayMapper days;
    private final ReviewPassLookupService reviewPasses;

    @Override
    public Map<Long, ExecutionRow> totals(Collection<Long> taskIds) {
        String ids = taskIds.toString();
        return Stream.of(source.plannedSegments(ids), source.unplannedSegments(ids), source.plannedStates(ids))
            .flatMap(List::stream)
            .collect(Collectors.toMap(ExecutionRow::taskId, Function.identity(), TaskExecutionReadServiceImpl::merge));
    }

    @Override
    public Map<Long, Investment> investments(Collection<Long> taskIds, LocalDate from, LocalDate until) {
        if (taskIds.isEmpty()) {
            return Map.of();
        }
        String keys = taskIds.toString();
        return Stream.of(source.plannedInvestment(keys, from, until), source.unplannedInvestment(keys, from, until))
            .flatMap(List::stream)
            .collect(Collectors.toMap(InvestmentRow::taskId,
                row -> new Investment(row.totalMillis(), row.intervalMillis()), Investment::add));
    }

    private static ExecutionRow merge(ExecutionRow left, ExecutionRow right) {
        Long duration = left.durationMillis();
        if (right.durationMillis() != null) {
            duration = duration == null ? right.durationMillis() : duration + right.durationMillis();
        }
        LocalDate earliest = left.firstExecutedDate().isBefore(right.firstExecutedDate())
            ? left.firstExecutedDate() : right.firstExecutedDate();
        return new ExecutionRow(left.taskId(), duration, earliest,
            Math.max(left.lastExecutedAt(), right.lastExecutedAt()),
            left.runningStartedAt() == null ? right.runningStartedAt() : left.runningStartedAt());
    }

    @Override
    public Set<Long> pausedTasks(Collection<Long> taskIds, LocalDate date) {
        if (taskIds.isEmpty()) {
            return Set.of();
        }
        String ids = taskIds.toString();
        Set<Long> paused = new HashSet<>(source.pausedUnplannedTasks(ids, date.toString()));
        Map<Long, Long> planItems = source.pausedPlanItems(ids, date.toString()).stream()
            .collect(Collectors.toMap(PausedPlanItemRow::planItemId, PausedPlanItemRow::taskId));
        if (!planItems.isEmpty()) {
            source.executionPlanStates(planItems.keySet().toString()).stream()
                .filter(state -> state.getStatus() == ExecutionStatus.IN_PROGRESS)
                .map(state -> planItems.get(state.getPlanItemId()))
                .forEach(paused::add);
        }
        return paused;
    }

    @Override
    public HistoryPage page(long taskId, String taskName, LocalDate before, int limit) {
        ExecutionEntries facts = entries(taskId, taskName, false);
        List<Entry> entries = facts.entries();
        List<LocalDate> dates = entries.stream().map(Entry::date).distinct().sorted(Comparator.reverseOrder()).toList();
        List<LocalDate> window = dates.stream().filter(date -> before == null || date.isBefore(before))
            .limit((long)limit + 1).toList();
        if (window.isEmpty()) {
            return new HistoryPage(List.of(), dates.size(), null);
        }
        Set<LocalDate> selected = Set.copyOf(window.subList(0, Math.min(limit, window.size())));
        LocalDate nextBefore = window.size() > limit ? window.get(limit - 1) : null;
        List<Entry> visible = entries.stream().filter(row -> selected.contains(row.date()))
            .sorted(Comparator.comparing(Entry::date).reversed()
                .thenComparing(Entry::startAt, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparingLong(row -> row.owner().id()))
            .toList();
        return new HistoryPage(historyRows(visible, facts.dispositions()), dates.size(), nextBefore);
    }

    @Override
    public SearchPage search(long taskId, String taskName, TaskExecutionFactSearchDTO query) {
        LocalDate from = query.dateFrom();
        LocalDate to = query.dateTo();
        String text = query.q();
        boolean noCriteria = text == null && from == null && to == null;
        boolean blankText = text != null && text.isBlank();
        if (noCriteria || blankText) {
            throw ListQueryParameters.invalid("q");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw ListQueryParameters.invalid("dateTo");
        }
        FactPosition before = parseCursor(taskId, query.before());
        int limit = query.limit() == null ? DEFAULT_SEARCH_LIMIT : query.limit();
        ExecutionEntries facts = entries(taskId, taskName, true);
        List<Entry> matches = facts.entries().stream()
            .filter(entry -> (from == null || !entry.date().isBefore(from))
                && (to == null || !entry.date().isAfter(to)) && entry.contains(text))
            .toList();
        List<Entry> window = matches.stream()
            .filter(entry -> before == null || FACT_ORDER.compare(entry.factPosition(), before) > 0)
            .sorted(Comparator.comparing(Entry::factPosition, FACT_ORDER))
            .limit((long)limit + 1).toList();
        boolean more = window.size() > limit;
        List<Entry> selected = more ? window.subList(0, limit) : window;
        String next = more ? cursor(taskId, selected.getLast().factPosition()) : null;
        return new SearchPage(historyRows(selected, facts.dispositions()), matches.size(), next);
    }

    private static String cursor(long taskId, FactPosition position) {
        String data = String.join(":", FACT_CURSOR_PREFIX, Long.toString(taskId), position.date().toString(),
            position.kind().name(), Long.toString(position.id()));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(data.getBytes(StandardCharsets.UTF_8));
    }

    private static FactPosition parseCursor(long taskId, String before) {
        if (before == null) {
            return null;
        }
        try {
            String[] parts = new String(Base64.getUrlDecoder().decode(before), StandardCharsets.UTF_8).split(":");
            if (parts.length == FACT_CURSOR_PARTS) {
                FactPosition position = new FactPosition(LocalDate.parse(parts[2]),
                    SegmentOwnerType.valueOf(parts[3]), Long.parseLong(parts[4]));
                if (before.equals(cursor(taskId, position))) {
                    return position;
                }
            }
        } catch (IllegalArgumentException | DateTimeParseException exception) {
            throw ListQueryParameters.invalid("before");
        }
        throw ListQueryParameters.invalid("before");
    }

    private ExecutionEntries entries(long taskId, String taskName, boolean includeVoidedNotes) {
        List<PlanSnapshotRow> snapshots = source.executionPlanSnapshots(taskId);
        List<ActivityHistoryRow> activities = source.executionActivityRows(taskId);
        List<Long> planIds = snapshots.stream().map(PlanSnapshotRow::id).toList();
        String planJson = planIds.toString();
        String activityJson = activities.stream().map(ActivityHistoryRow::id).toList().toString();
        Map<Long, PlanItemExecution> states =
            planIds.isEmpty() ? Map.of() : source.executionPlanStates(planJson).stream()
                .collect(Collectors.toMap(PlanItemExecution::getPlanItemId, Function.identity()));
        Map<Owner, ExecutionDispositionRow> dispositions = source.executionDispositions(planJson, activityJson).stream()
            .collect(Collectors.toMap(row -> Owner.of(row.planId(), row.activityId()), Function.identity()));
        Set<Long> withSegment = planIds.isEmpty() ? Set.of() : Set.copyOf(source.executionSegmentOwners(planJson));
        Set<Long> feedback = Set.copyOf(source.executionFeedbackOwners(planJson));
        CarrierConfirmations confirmations = reviewPasses.confirmations(
            snapshots.stream().filter(plan -> plan.reviewRound() != null).map(PlanSnapshotRow::id)
                .collect(Collectors.toSet()),
            activities.stream().filter(activity -> activity.reviewRound() != null).map(ActivityHistoryRow::id)
                .collect(Collectors.toSet()));
        List<Entry> entries = new ArrayList<>();
        for (PlanSnapshotRow plan : snapshots) {
            PlanItemExecution state = states.get(plan.id());
            Owner key = new Owner(SegmentOwnerType.PLAN_ITEM, plan.id());
            if (state == null) {
                continue;
            }
            String note = state.getNoteVoidedAt() == null ? state.getNote() : null;
            Long confirmedAt = confirmations.planItems().get(plan.id());
            boolean hasExecution = withSegment.contains(plan.id()) || state.getStatus() != ExecutionStatus.NOT_STARTED
                || state.getEstimatedProgress() != null || confirmedAt != null;
            boolean hasAnnotation = state.getExecutionPosition() != null || state.getIssue() != null || note != null
                || (includeVoidedNotes && state.getNoteVoidedAt() != null);
            if (hasExecution || hasAnnotation || dispositions.containsKey(key) || feedback.contains(plan.id())) {
                entries.add(new Entry(key, plan.date(), taskName, plan.startAt(), plan.endAt(), state.getStatus(),
                    state.getEstimatedProgress(), state.getExecutionPosition(), state.getIssue(), note,
                    state.getNoteVoidedAt() != null, plan.reviewRound(), confirmedAt));
            }
        }
        for (ActivityHistoryRow activity : activities) {
            entries.add(new Entry(new Owner(SegmentOwnerType.UNPLANNED_ACTIVITY, activity.id()), activity.date(),
                activity.name(), null, null, null, activity.progress(), activity.position(), activity.issue(),
                activity.note(), activity.noteVoidedAt() != null, activity.reviewRound(),
                confirmations.activities().get(activity.id())));
        }
        return new ExecutionEntries(entries, dispositions);
    }

    private List<RecentExecutionRow> historyRows(List<Entry> visible,
        Map<Owner, ExecutionDispositionRow> dispositions) {
        if (visible.isEmpty()) {
            return List.of();
        }
        List<String> dates = visible.stream().map(row -> row.date().toString()).distinct().toList();
        Map<String, String> zones = days.selectByIds(dates).stream()
            .collect(Collectors.toMap(BusinessDay::getBusinessDate, BusinessDay::getZoneId));
        List<Long> visiblePlanIds = new ArrayList<>();
        List<Long> visibleActivityIds = new ArrayList<>();
        for (Entry row : visible) {
            (row.owner().kind() == SegmentOwnerType.PLAN_ITEM ? visiblePlanIds : visibleActivityIds)
                .add(row.owner().id());
        }
        Map<Owner, List<ExecutionSegment>> segments = source.recentSegments(
            visiblePlanIds.toString(), visibleActivityIds.toString()).stream()
            .collect(
                Collectors.groupingBy(segment -> Owner.of(segment.getPlanItemId(), segment.getUnplannedActivityId())));
        Map<Owner, Long> durations = HashMap.newHashMap(visible.size());
        Map<LocalDate, Long> dayTotals = HashMap.newHashMap(zones.size());
        for (Entry row : visible) {
            for (ExecutionSegment segment : segments.getOrDefault(row.owner(), List.of())) {
                if (segment.getEndedAt() != null) {
                    long millis = segment.getEndedAt() - segment.getStartedAt();
                    durations.merge(row.owner(), millis, Long::sum);
                    dayTotals.merge(row.date(), millis, Long::sum);
                }
            }
        }
        return visible.stream().map(row -> {
            ExecutionDispositionRow disposition = dispositions.get(row.owner());
            return new RecentExecutionRow(row.owner().kind(), row.owner().id(), row.date(), row.name(),
                zones.get(row.date().toString()), row.startAt(), row.endAt(), row.status(),
                durations.get(row.owner()), row.progress(), row.position(), row.issue(), row.note(),
                row.noteVoided(), row.round(), row.reviewPassConfirmedAt(),
                disposition == null ? null : disposition.kind(),
                disposition == null ? null : disposition.notBeforeDate(),
                dayTotals.get(row.date()), segments.getOrDefault(row.owner(), List.of()));
        }).toList();
    }

    @Override
    public Map<Long, List<QuickFeedbackVO>> quickFeedback(List<Long> planItemIds) {
        if (planItemIds.isEmpty()) {
            return Map.of();
        }
        return planItems.selectList(Wrappers.<PlanItem>query()
            .select("id", "time_short", "time_long", "reasonable_minutes", "not_now", "reconsider_date")
            .apply("id IN (SELECT value FROM json_each({0}))", planItemIds.toString())
            .and(query -> query.eq("time_short", 1).or().eq("time_long", 1).or().eq("not_now", 1))).stream()
            .collect(Collectors.toMap(PlanItem::getId, QuickFeedbackConverter::fromPlanItem));
    }

    private record ExecutionEntries(List<Entry> entries, Map<Owner, ExecutionDispositionRow> dispositions) {
    }

    private record FactPosition(LocalDate date, SegmentOwnerType kind, long id) {
    }

    private record Owner(SegmentOwnerType kind, long id) {
        static Owner of(Long plan, Long activity) {
            return plan != null ? new Owner(SegmentOwnerType.PLAN_ITEM, plan)
                : new Owner(SegmentOwnerType.UNPLANNED_ACTIVITY, activity);
        }
    }

    private record Entry(Owner owner, LocalDate date, String name, Long startAt, Long endAt, ExecutionStatus status,
        Integer progress, String position, String issue, String note, boolean noteVoided, Integer round,
        Long reviewPassConfirmedAt) {
        FactPosition factPosition() {
            return new FactPosition(date, owner.kind(), owner.id());
        }

        boolean contains(String text) {
            return text == null || name.contains(text) || note != null && note.contains(text)
                || position != null && position.contains(text) || issue != null && issue.contains(text);
        }
    }
}
