package com.planloom.goal.service;

import com.planloom.common.DependencyGraph;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalAttributionMapper;
import com.planloom.goal.mapper.GoalAttributionMapper.GoalRecord;
import com.planloom.goal.mapper.GoalAttributionMapper.PhaseRecord;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.GoalMapper.PhaseTaskCount;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GoalAttributionService {
    private final GoalAttributionMapper mapper;
    private final GoalMapper goals;

    public References references(Set<Long> goals, Set<Long> phases) {
        List<PhaseRecord> requestedPhases = phases.isEmpty() ? List.of() : mapper.phases(phases.toString());
        List<GoalRecord> requestedGoals = goals.isEmpty() ? List.of() : mapper.goals(goals.toString());
        List<PhaseRecord> goalPhases = requestedGoals.isEmpty()
            ? List.of() : mapper.phasesByGoalIds(goals.toString());
        Set<Long> countIds = new HashSet<>();
        requestedPhases.forEach(row -> countIds.add(row.id()));
        goalPhases.forEach(row -> countIds.add(row.id()));
        Map<Long, PhaseTaskCount> counts = countIds.isEmpty() ? Map.of()
            : this.goals.phaseTaskCounts(countIds.toString()).stream()
                .collect(Collectors.toMap(PhaseTaskCount::phaseId, Function.identity()));

        DependencyGraph<Long> precedence = phaseGraph(goals.isEmpty()
            ? List.of() : mapper.phasePrecedences(goals.toString()));
        Map<Long, PhaseRecord> phaseRecords = goalPhases.stream()
            .collect(Collectors.toMap(PhaseRecord::id, Function.identity()));
        Map<Long, PhaseRow> foundPhases = requestedPhases.stream()
            .map(row -> new PhaseRow(row.id(), row.goalId(), row.name(), phaseStatus(row, counts.get(row.id())),
                unmetPhaseIds(precedence, row.id(), id -> phaseStatus(phaseRecords.get(id), counts.get(id))).stream()
                    .map(id -> phaseRef(id, phaseRecords.get(id).name())).toList()))
            .collect(Collectors.toMap(PhaseRow::id, Function.identity()));
        Map<Long, List<PhaseRecord>> phasesByGoal = goalPhases.stream()
            .collect(Collectors.groupingBy(PhaseRecord::goalId));
        Map<Long, GoalRow> foundGoals = requestedGoals.stream()
            .map(row -> new GoalRow(row.id(), row.name(),
                goalStatus(row, phasesByGoal.getOrDefault(row.id(), List.of()), counts), row.archivedAt()))
            .collect(Collectors.toMap(GoalRow::id, Function.identity()));
        return new References(foundGoals, foundPhases);
    }

    static DependencyGraph<Long> phaseGraph(Collection<PhasePrecedence> edges) {
        return new DependencyGraph<>(edges.stream()
            .sorted(Comparator.comparingLong(PhasePrecedence::predecessorPhaseId)
                .thenComparingLong(PhasePrecedence::successorPhaseId))
            .collect(Collectors.groupingBy(PhasePrecedence::predecessorPhaseId, LinkedHashMap::new,
                Collectors.mapping(PhasePrecedence::successorPhaseId, Collectors.toList()))));
    }

    static List<Long> unmetPhaseIds(DependencyGraph<Long> graph, long phaseId,
        Function<Long, Phase.Status> statuses) {
        return graph.ancestors(phaseId).stream().filter(id -> !statuses.apply(id).satisfiesPrecedence())
            .sorted().toList();
    }

    static PreviewRefVO phaseRef(long id, String name) {
        return new PreviewRefVO(RefTargetType.PHASE, Long.toString(id), name, false);
    }

    private static Phase.Status phaseStatus(PhaseRecord row, PhaseTaskCount count) {
        return row.status() != Phase.Status.CANCELLED && count != null && count.total() > 0
            && count.done() == count.total() ? Phase.Status.COMPLETED : row.status();
    }

    private static Status goalStatus(GoalRecord row, List<PhaseRecord> phases, Map<Long, PhaseTaskCount> counts) {
        if (row.status() != Status.ACTIVE) {
            return row.status();
        }
        List<PhaseRecord> activePhases = phases.stream()
            .filter(phase -> phase.status() != Phase.Status.CANCELLED)
            .toList();
        if (activePhases.isEmpty()) {
            return row.status();
        }
        boolean completed = activePhases.stream()
            .allMatch(phase -> phaseStatus(phase, counts.get(phase.id())) == Phase.Status.COMPLETED);
        return completed ? Status.COMPLETED : row.status();
    }

    public record References(Map<Long, GoalRow> goals, Map<Long, PhaseRow> phases) {
    }

    public record GoalRow(long id, String name, Status status, Long archivedAt) {
    }

    public record PhaseRow(long id, long goalId, String name, Phase.Status status,
        List<PreviewRefVO> unmetPredecessorPhases) {
    }
}
