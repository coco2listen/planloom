package com.planloom.task.service;

import com.planloom.common.web.ListQueryParameters;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.execution.mapper.TaskExecutionMapper;
import com.planloom.execution.mapper.TaskExecutionMapper.InvestmentRow;
import com.planloom.execution.mapper.TaskExecutionMapper.PausedPlanItemRow;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.model.enums.ExecutionEnums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.execution.model.vo.ExecutionResponseVO.QuickFeedbackVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierConfirmations;
import com.planloom.settings.mapper.BusinessDayMapper;
import com.planloom.settings.model.entity.BusinessDay;
import com.planloom.task.model.dto.TaskRequestDTO.TaskExecutionFactSearchDTO;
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

@Service
@RequiredArgsConstructor
public class TaskExecutionReadService {
    private static final Comparator<FactPosition> FACT_ORDER = Comparator.comparing(FactPosition::date).reversed()
        .thenComparing(FactPosition::kind).thenComparing(Comparator.comparingLong(FactPosition::id).reversed());
    private static final int DEFAULT_SEARCH_LIMIT = 10;
    private static final String FACT_CURSOR_PREFIX = "f1";
    private static final int FACT_CURSOR_PARTS = 5;

    private final TaskExecutionMapper source;
    private final BusinessDayMapper days;
    private final ReviewPassLookupService reviewPasses;

    public Map<Long, ExecutionRow> totals(Collection<Long> taskIds) {
        String ids = taskIds.toString();
        return Stream.of(source.plannedSegments(ids), source.unplannedSegments(ids), source.plannedStates(ids))
            .flatMap(List::stream)
            .collect(Collectors.toMap(ExecutionRow::taskId, Function.identity(), TaskExecutionReadService::merge));
    }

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
                .map(state -> planItems.get(state.getId())).forEach(paused::add);
        }
        return paused;
    }

    public HistoryPage page(long taskId, String taskName, LocalDate before, int limit) {
        List<Entry> entries = entries(taskId, taskName);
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
        return new HistoryPage(historyRows(visible), dates.size(), nextBefore);
    }

    public SearchPage search(long taskId, String taskName, TaskExecutionFactSearchDTO query) {
        LocalDate from = query.dateFrom();
        LocalDate to = query.dateTo();
        String text = query.q();
        boolean invalidText = text == null && from == null && to == null || text != null && text.isBlank();
        if (invalidText) {
            throw ListQueryParameters.invalid("q");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw ListQueryParameters.invalid("dateTo");
        }
        FactPosition before = parseCursor(taskId, query.before());
        int limit = query.limit() == null ? DEFAULT_SEARCH_LIMIT : query.limit();
        List<Entry> matches = entries(taskId, taskName).stream()
            .filter(e -> (from == null || !e.date().isBefore(from)) && (to == null || !e.date().isAfter(to))
                && e.contains(text))
            .toList();
        List<Entry> window = matches.stream()
            .filter(e -> before == null || FACT_ORDER.compare(e.factPosition(), before) > 0)
            .sorted(Comparator.comparing(Entry::factPosition, FACT_ORDER)).limit((long)limit + 1).toList();
        boolean more = window.size() > limit;
        List<Entry> selected = more ? window.subList(0, limit) : window;
        return new SearchPage(historyRows(selected), matches.size(),
            more ? cursor(taskId, selected.getLast().factPosition()) : null);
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
                FactPosition pos = new FactPosition(LocalDate.parse(parts[2]), SegmentOwnerType.valueOf(parts[3]),
                    Long.parseLong(parts[4]));
                if (before.equals(cursor(taskId, pos))) {
                    return pos;
                }
            }
        } catch (IllegalArgumentException | DateTimeParseException exception) {
            throw ListQueryParameters.invalid("before");
        }
        throw ListQueryParameters.invalid("before");
    }

    private List<Entry> entries(long taskId, String taskName) {
        List<PlanItem> plans = source.executionPlanRows(taskId);
        List<UnplannedActivity> activities = source.executionActivityRows(taskId);
        List<Long> planIds = plans.stream().map(PlanItem::getId).toList();
        Set<Long> withSegment = planIds.isEmpty() ? Set.of()
            : Set.copyOf(source.executionSegmentOwners(planIds.toString()));
        CarrierConfirmations confirmations = reviewPasses.confirmations(
            plans.stream().filter(p -> p.getReviewRound() != null).map(PlanItem::getId).collect(Collectors.toSet()),
            activities.stream().filter(a -> a.getReviewRound() != null).map(UnplannedActivity::getId)
                .collect(Collectors.toSet()));
        List<Entry> entries = new ArrayList<>();
        for (PlanItem plan : plans) {
            Long confirmedAt = confirmations.planItems().get(plan.getId());
            List<QuickFeedbackVO> feedback = ExecutionService.quickFeedbackFromPlanItem(plan);
            boolean hasExecution = withSegment.contains(plan.getId()) || plan.getStatus() != ExecutionStatus.NOT_STARTED
                || plan.getEstimatedProgress() != null || confirmedAt != null;
            boolean hasAnnotation = plan.getExecutionPosition() != null || plan.getIssue() != null
                || plan.getNote() != null || plan.getDispositionKind() != null;
            if (hasExecution || hasAnnotation || !feedback.isEmpty()) {
                entries.add(new Entry(new Owner(SegmentOwnerType.PLAN_ITEM, plan.getId()),
                    LocalDate.parse(plan.getBusinessDate()), taskName, plan.getStartAt(), plan.getEndAt(),
                    plan.getStatus(), plan.getEstimatedProgress(), plan.getExecutionPosition(), plan.getIssue(),
                    plan.getNote(), plan.getReviewRound(), confirmedAt, plan.getDispositionKind(),
                    plan.getNotBeforeDate(), feedback));
            }
        }
        for (UnplannedActivity activity : activities) {
            entries.add(new Entry(new Owner(SegmentOwnerType.UNPLANNED_ACTIVITY, activity.getId()),
                LocalDate.parse(activity.getBusinessDate()), activity.getName(), null, null, null,
                activity.getEstimatedProgress(), activity.getExecutionPosition(), activity.getIssue(),
                activity.getNote(), activity.getReviewRound(), confirmations.activities().get(activity.getId()),
                activity.getDispositionKind(), activity.getNotBeforeDate(),
                ExecutionService.quickFeedbackFromActivity(activity)));
        }
        return entries;
    }

    private List<RecentExecutionRow> historyRows(List<Entry> visible) {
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
        Map<Owner, List<ExecutionSegment>> segments = source
            .recentSegments(visiblePlanIds.toString(), visibleActivityIds.toString()).stream()
            .collect(Collectors.groupingBy(s -> Owner.of(s.getPlanItemId(), s.getUnplannedActivityId())));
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
        return visible.stream()
            .map(row -> new RecentExecutionRow(row.owner().kind(), row.owner().id(), row.date(), row.name(),
                zones.get(row.date().toString()), row.startAt(), row.endAt(), row.status(),
                durations.get(row.owner()), row.progress(), row.position(), row.issue(), row.note(), false, row.round(),
                row.reviewPassConfirmedAt(), row.disposition(), row.notBeforeDate(), dayTotals.get(row.date()),
                segments.getOrDefault(row.owner(), List.of()), row.feedback()))
            .toList();
    }

    public record Investment(long totalMillis, long intervalMillis) {
        public Investment add(Investment other) {
            return new Investment(totalMillis + other.totalMillis, intervalMillis + other.intervalMillis);
        }
    }

    public record HistoryPage(List<RecentExecutionRow> rows, int total, LocalDate nextBefore) {
    }

    public record SearchPage(List<RecentExecutionRow> rows, int total, String nextCursor) {
    }

    public record ExecutionRow(long taskId, Long durationMillis, LocalDate firstExecutedDate, long lastExecutedAt,
        Long runningStartedAt) {
    }

    public record RecentExecutionRow(SegmentOwnerType kind, long id, LocalDate businessDate, String title,
        String zoneId, Long plannedStartAt, Long plannedEndAt, ExecutionStatus executionStatus, Long durationMillis,
        Integer estimatedProgress, String executionPosition, String issue, String note, boolean noteVoided,
        Integer reviewRound, Long reviewPassConfirmedAt, DispositionKind disposition, LocalDate notBeforeDate,
        Long dayMillis, List<ExecutionSegment> segments, List<QuickFeedbackVO> quickFeedback) {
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
        Integer progress, String position, String issue, String note, Integer round, Long reviewPassConfirmedAt,
        DispositionKind disposition, LocalDate notBeforeDate, List<QuickFeedbackVO> feedback) {
        FactPosition factPosition() {
            return new FactPosition(date, owner.kind(), owner.id());
        }

        boolean contains(String text) {
            return text == null || name.contains(text) || note != null && note.contains(text)
                || position != null && position.contains(text) || issue != null && issue.contains(text);
        }
    }
}
