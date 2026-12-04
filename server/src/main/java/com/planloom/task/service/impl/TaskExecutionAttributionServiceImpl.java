package com.planloom.task.service.impl;

import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.task.mapper.AttributionCorrectionMapper;
import com.planloom.task.mapper.ExecutionSegmentGoalMapper;
import com.planloom.task.mapper.ExecutionSegmentGoalMapper.SegmentGoal;
import com.planloom.task.model.entity.AttributionCorrection;
import com.planloom.task.service.TaskExecutionAttributionService;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * 根据归属区间与已确认更正，维护执行投入的目标集合。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class TaskExecutionAttributionServiceImpl implements TaskExecutionAttributionService {
    private final ExecutionSegmentGoalMapper goals;
    private final AttributionCorrectionMapper corrections;
    private final ObjectMapper json;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void materialize(long segmentId, Long taskId, LocalDate businessDate, long startedAt) {
        goals.deleteForSegment(segmentId);
        if (taskId == null) {
            return;
        }
        goals.insertFromPeriods(segmentId, taskId, startedAt);
        List<AttributionCorrection> rules = corrections.intersecting(taskId, businessDate, businessDate);
        if (rules.isEmpty()) {
            return;
        }
        Set<Long> before = grouped(goals.materialized(List.of(segmentId).toString())).getOrDefault(segmentId, Set.of());
        Set<Long> after = apply(before, rules, businessDate);
        if (!before.equals(after)) {
            goals.deleteForSegment(segmentId);
            writeGoals(after.stream().map(goal -> new SegmentGoal(segmentId, goal)).toList());
        }
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void removeForSegment(long segmentId) {
        goals.deleteForSegment(segmentId);
    }

    @Override
    public List<SegmentChange> preview(AttributionCorrection candidate) {
        long taskId = candidate.taskId();
        LocalDate from = candidate.dateFrom();
        LocalDate to = candidate.dateTo();
        List<ExecutionSegment> segments = segments(taskId, from, to);
        if (segments.isEmpty()) {
            return List.of();
        }
        String ids = segments.stream().map(ExecutionSegment::getId).toList().toString();
        List<AttributionCorrection> rules = corrections.intersecting(taskId, from, to);
        boolean backdated = !rules.isEmpty() && rules.getLast().confirmedAt() > candidate.confirmedAt();
        Map<Long, Set<Long>> current = grouped(goals.materialized(ids));
        if (!backdated) {
            return changes(segments, current, current, List.of(), List.of(candidate));
        }
        // 时钟回拨时，新规则可能排在既有规则前面，需要以开始时刻的区间重放。
        Map<Long, Set<Long>> baseline = grouped(goals.periodGoals(taskId, ids));
        List<AttributionCorrection> ordered = new ArrayList<>(rules);
        ordered.add(candidate);
        ordered.sort(Comparator.comparingLong(AttributionCorrection::confirmedAt));
        return changes(segments, current, baseline, rules, ordered);
    }

    @Override
    public List<SegmentAttribution> current(long taskId, LocalDate from, LocalDate to) {
        List<ExecutionSegment> segments = segments(taskId, from, to);
        if (segments.isEmpty()) {
            return List.of();
        }
        Map<Long, Set<Long>> current = grouped(goals.materialized(segments.stream().map(ExecutionSegment::getId)
            .toList().toString()));
        return segments.stream().map(segment -> new SegmentAttribution(segment.getId(),
            LocalDate.parse(segment.getBusinessDate()), segment.getStartedAt(), segment.getEndedAt(),
            segment.getVoidedAt() != null, current.getOrDefault(segment.getId(), Set.of()))).toList();
    }

    private List<ExecutionSegment> segments(long taskId, LocalDate from, LocalDate to) {
        List<ExecutionSegment> segments = new ArrayList<>(goals.planned(taskId, from, to));
        segments.addAll(goals.unplanned(taskId, from, to));
        segments.sort(Comparator.comparing(ExecutionSegment::getId));
        return segments;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void replace(List<SegmentChange> changes) {
        if (changes.isEmpty()) {
            return;
        }
        goals.deleteForSegments(changes.stream().map(SegmentChange::id).toList().toString());
        writeGoals(changes.stream().flatMap(change -> change.after().stream()
            .map(goal -> new SegmentGoal(change.id(), goal))).toList());
    }

    private void writeGoals(List<SegmentGoal> rows) {
        if (!rows.isEmpty()) {
            goals.insertGoals(json.writeValueAsString(rows));
        }
    }

    private static Map<Long, Set<Long>> grouped(List<SegmentGoal> rows) {
        Map<Long, Set<Long>> grouped = HashMap.newHashMap(rows.size());
        for (SegmentGoal row : rows) {
            grouped.computeIfAbsent(row.segmentId(), ignored -> new TreeSet<>()).add(row.goalId());
        }
        return grouped;
    }

    private static List<SegmentChange> changes(List<ExecutionSegment> segments, Map<Long, Set<Long>> current,
        Map<Long, Set<Long>> baseline, List<AttributionCorrection> oldRules, List<AttributionCorrection> newRules) {
        List<SegmentChange> changes = new ArrayList<>();
        for (ExecutionSegment segment : segments) {
            long id = segment.getId();
            LocalDate date = LocalDate.parse(segment.getBusinessDate());
            Set<Long> stored = current.getOrDefault(id, Set.of());
            Set<Long> initial = baseline.getOrDefault(id, Set.of());
            Set<Long> before = apply(initial, oldRules, date);
            Set<Long> after = apply(initial, newRules, date);
            if (!before.equals(after)) {
                Set<Long> adjusted = new TreeSet<>(stored);
                before.stream().filter(goal -> !after.contains(goal)).forEach(adjusted::remove);
                after.stream().filter(goal -> !before.contains(goal)).forEach(adjusted::add);
                if (!stored.equals(adjusted)) {
                    changes.add(new SegmentChange(id, date, segment.getStartedAt(), segment.getEndedAt(),
                        segment.getVoidedAt(), new TreeSet<>(stored), adjusted));
                }
            }
        }
        return changes;
    }

    private static Set<Long> apply(Set<Long> initial, List<AttributionCorrection> rules, LocalDate date) {
        Set<Long> effective = new TreeSet<>(initial);
        for (AttributionCorrection rule : rules) {
            if (!date.isBefore(rule.dateFrom()) && !date.isAfter(rule.dateTo())
                && effective.remove(rule.fromGoalId()) && rule.toGoalId() != null) {
                effective.add(rule.toGoalId());
            }
        }
        return effective;
    }

}
