package com.planloom.task.service.impl;

import com.planloom.execution.model.entity.PlanItemExecution;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewPassLookupService.CarrierConfirmations;
import com.planloom.settings.mapper.BusinessDayMapper;
import com.planloom.settings.model.entity.BusinessDay;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.mapper.TaskMapper.ActivityHistoryRow;
import com.planloom.task.mapper.TaskMapper.DetailExecutionRow;
import com.planloom.task.mapper.TaskMapper.ExecutionDispositionRow;
import com.planloom.task.mapper.TaskMapper.OwnerDurationRow;
import com.planloom.task.mapper.TaskMapper.PlanSnapshotRow;
import com.planloom.task.mapper.TaskMapper.RecentExecutionRow;
import com.planloom.task.model.entity.Task;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * 在任务详情的读事务内批读执行来源，聚合子树及按日期分页的执行历史。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@RequiredArgsConstructor
class TaskExecutionFacts {
    private final TaskMapper tasks;
    private final BusinessDayMapper days;
    private final ReviewPassLookupService reviewPasses;

    Map<Long, DetailExecutionRow> totals(List<Task> subtree) {
        String ids = subtree.stream().map(Task::id).toList().toString();
        return Stream.of(tasks.detailPlannedSegments(ids), tasks.detailUnplannedSegments(ids),
            tasks.detailPlannedStates(ids)).flatMap(List::stream)
            .collect(Collectors.toMap(DetailExecutionRow::taskId, Function.identity(), TaskExecutionFacts::merge));
    }

    private static DetailExecutionRow merge(DetailExecutionRow left, DetailExecutionRow right) {
        Long duration = Stream.of(left.durationMillis(), right.durationMillis()).filter(Objects::nonNull)
            .reduce(Long::sum).orElse(null);
        LocalDate earliest = left.firstExecutedDate().isBefore(right.firstExecutedDate())
            ? left.firstExecutedDate() : right.firstExecutedDate();
        return new DetailExecutionRow(left.taskId(), duration, earliest);
    }

    HistoryPage page(Task task, LocalDate before, int limit) {
        List<PlanSnapshotRow> snapshots = tasks.executionPlanSnapshots(task.id());
        List<ActivityHistoryRow> activities = tasks.executionActivityRows(task.id());
        List<Long> planIds = snapshots.stream().map(PlanSnapshotRow::id).toList();
        String planJson = planIds.toString();
        String activityJson = activities.stream().map(ActivityHistoryRow::id).toList().toString();
        Map<Long, PlanItemExecution> states =
            planIds.isEmpty() ? Map.of() : tasks.executionPlanStates(planJson).stream()
                .collect(Collectors.toMap(PlanItemExecution::getPlanItemId, Function.identity()));
        Map<Owner, OwnerDurationRow> durations = tasks.executionOwnerDurations(planJson, activityJson).stream()
            .collect(Collectors.toMap(row -> Owner.of(row.planId(), row.activityId()), Function.identity()));
        Map<Owner, ExecutionDispositionRow> dispositions = tasks.executionDispositions(planJson, activityJson).stream()
            .collect(Collectors.toMap(row -> Owner.of(row.planId(), row.activityId()), Function.identity()));
        Set<Long> feedback = Set.copyOf(tasks.executionFeedbackOwners(planJson));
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
            if (confirmedAt != null || state.getStatus() != ExecutionStatus.NOT_STARTED
                || state.getEstimatedProgress() != null
                || state.getExecutionPosition() != null || state.getIssue() != null || note != null
                || dispositions.containsKey(key) || durations.containsKey(key) || feedback.contains(plan.id())) {
                entries.add(new Entry(key, plan.date(), task.name(), plan.startAt(), plan.endAt(), state.getStatus(),
                    state.getEstimatedProgress(), state.getExecutionPosition(), state.getIssue(), note,
                    plan.reviewRound(), confirmedAt, state.getUpdatedAt()));
            }
        }
        for (ActivityHistoryRow activity : activities) {
            entries.add(new Entry(new Owner(SegmentOwnerType.UNPLANNED_ACTIVITY, activity.id()), activity.date(),
                activity.name(), null, null, null, activity.progress(), activity.position(), activity.issue(),
                activity.note(), activity.reviewRound(),
                confirmations.activities().get(activity.id()), activity.updatedAt()));
        }

        List<LocalDate> dates = entries.stream().map(Entry::date).distinct().sorted(Comparator.reverseOrder()).toList();
        List<LocalDate> window = dates.stream().filter(date -> before == null || date.isBefore(before))
            .limit((long)limit + 1).toList();
        if (window.isEmpty()) {
            return new HistoryPage(List.of(), dates.size(), null);
        }
        Set<LocalDate> selected = Set.copyOf(window.subList(0, Math.min(limit, window.size())));
        LocalDate nextBefore = window.size() > limit ? window.get(limit - 1) : null;
        Map<String, String> zones = days.selectByIds(selected.stream().map(LocalDate::toString).toList()).stream()
            .collect(Collectors.toMap(BusinessDay::getBusinessDate, BusinessDay::getZoneId));
        Entry latest = entries.stream().filter(row -> row.progress() != null)
            .max(Comparator.comparing(Entry::date).thenComparingLong(Entry::updatedAt)
                .thenComparingLong(row -> row.owner().id()))
            .orElse(null);
        List<Entry> visible = entries.stream().filter(row -> selected.contains(row.date()))
            .sorted(Comparator.comparing(Entry::date).reversed()
                .thenComparing(Entry::startAt, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparingLong(row -> row.owner().id()))
            .toList();
        Map<LocalDate, Long> dayTotals = visible.stream().filter(row -> millis(durations, row.owner()) != null)
            .collect(Collectors.toMap(Entry::date, row -> millis(durations, row.owner()), Long::sum));
        List<RecentExecutionRow> rows = visible.stream().map(row -> {
            ExecutionDispositionRow disposition = dispositions.get(row.owner());
            return new RecentExecutionRow(row.owner().kind(), row.owner().id(), row.date(), row.name(),
                zones.get(row.date().toString()), row.startAt(), row.endAt(), row.status(),
                millis(durations, row.owner()), row.progress(), row.position(), row.issue(), row.note(),
                row.round(), row.reviewPassConfirmedAt(), disposition == null ? null : disposition.kind(),
                disposition == null ? null : disposition.notBeforeDate(),
                dates.size(), dayTotals.get(row.date()), latest == null ? null : latest.progress(),
                latest == null ? null : latest.date());
        }).toList();
        return new HistoryPage(rows, dates.size(), nextBefore);
    }

    /**
     * 按同一读快照选出的完整日期及日期总量。
     *
     * @author silas
     * @since 2026-11-21
     */
    record HistoryPage(List<RecentExecutionRow> rows, int total, LocalDate nextBefore) {
    }

    private static Long millis(Map<Owner, OwnerDurationRow> durations, Owner owner) {
        OwnerDurationRow row = durations.get(owner);
        return row == null ? null : row.millis();
    }

    private record Owner(SegmentOwnerType kind, long id) {
        static Owner of(Long plan, Long activity) {
            return plan != null ? new Owner(SegmentOwnerType.PLAN_ITEM, plan)
                : new Owner(SegmentOwnerType.UNPLANNED_ACTIVITY, activity);
        }
    }

    private record Entry(Owner owner, LocalDate date, String name, Long startAt, Long endAt, ExecutionStatus status,
        Integer progress, String position, String issue, String note, Integer round, Long reviewPassConfirmedAt,
        long updatedAt) {
    }
}
