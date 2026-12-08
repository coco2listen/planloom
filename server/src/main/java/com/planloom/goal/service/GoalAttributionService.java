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
import com.planloom.goal.model.entity.GoalPrecedence;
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
        Set<Long> requestedGoalIds = new HashSet<>(goals);
        requestedPhases.forEach(row -> requestedGoalIds.add(row.goalId()));
        List<GoalPrecedence> goalEdges = requestedGoalIds.isEmpty() ? List.of() : mapper.goalPrecedences();
        return references(requestedGoalIds, requestedPhases, goalEdges);
    }

    References references(Set<Long> requestedGoalIds, List<PhaseRecord> requestedPhases,
        List<GoalPrecedence> goalEdges) {
        DependencyGraph<Long> goalGraph = goalGraph(goalEdges);
        Map<Long, List<Long>> ancestors = requestedGoalIds.stream()
            .collect(Collectors.toMap(Function.identity(), goalGraph::ancestors));
        Set<Long> statusIds = new HashSet<>(requestedGoalIds);
        ancestors.values().forEach(statusIds::addAll);
        Set<Long> nameIds = new HashSet<>(statusIds);
        goalEdges.stream().filter(edge -> requestedGoalIds.contains(edge.predecessorGoalId()))
            .forEach(edge -> nameIds.add(edge.successorGoalId()));
        Map<Long, GoalRecord> goalRecords = nameIds.isEmpty() ? Map.of()
            : mapper.goals(nameIds.toString()).stream().collect(Collectors.toMap(GoalRecord::id, Function.identity()));
        List<PhaseRecord> goalPhases = statusIds.isEmpty() ? List.of() : mapper.phasesByGoalIds(statusIds.toString());
        Set<Long> countIds = new HashSet<>();
        requestedPhases.forEach(row -> countIds.add(row.id()));
        goalPhases.forEach(row -> countIds.add(row.id()));
        Map<Long, PhaseTaskCount> counts = countIds.isEmpty() ? Map.of()
            : this.goals.phaseTaskCounts(countIds.toString()).stream()
                .collect(Collectors.toMap(PhaseTaskCount::phaseId, Function.identity()));

        Set<Long> phaseGoalIds = requestedPhases.stream().map(PhaseRecord::goalId).collect(Collectors.toSet());
        DependencyGraph<Long> precedence = phaseGraph(phaseGoalIds.isEmpty()
            ? List.of() : mapper.phasePrecedences(phaseGoalIds.toString()));
        Map<Long, PhaseRecord> phaseRecords = goalPhases.stream()
            .collect(Collectors.toMap(PhaseRecord::id, Function.identity()));
        Map<Long, PhaseRow> foundPhases = requestedPhases.stream()
            .map(row -> new PhaseRow(row.id(), row.goalId(), row.name(),
                PhaseTaskCount.status(row.status(), counts.get(row.id())),
                unmetPhaseRefs(precedence, row.id(),
                    id -> PhaseTaskCount.status(phaseRecords.get(id).status(), counts.get(id)),
                    id -> phaseRecords.get(id).name())))
            .collect(Collectors.toMap(PhaseRow::id, Function.identity()));
        Map<Long, List<PhaseRecord>> phasesByGoal = goalPhases.stream()
            .collect(Collectors.groupingBy(PhaseRecord::goalId));
        Map<Long, Status> statuses = statusIds.stream().filter(goalRecords::containsKey)
            .collect(Collectors.toMap(Function.identity(),
                id -> goalStatus(goalRecords.get(id), phasesByGoal.getOrDefault(id, List.of()), counts)));
        Map<Long, List<Long>> predecessors = goalEdges.stream().collect(Collectors.groupingBy(
            GoalPrecedence::successorGoalId,
            Collectors.mapping(GoalPrecedence::predecessorGoalId, Collectors.toList())));
        Map<Long, List<Long>> successors = goalEdges.stream().collect(Collectors.groupingBy(
            GoalPrecedence::predecessorGoalId,
            Collectors.mapping(GoalPrecedence::successorGoalId, Collectors.toList())));
        Map<Long, GoalRow> foundGoals = requestedGoalIds.stream().filter(goalRecords::containsKey).map(id -> {
            GoalRecord row = goalRecords.get(id);
            List<PreviewRefVO> unmet =
                ancestors.get(id).stream().filter(parent -> !statuses.get(parent).satisfiesPrecedence())
                    .sorted().map(parent -> goalRef(goalRecords.get(parent))).toList();
            return new GoalRow(id, row.name(), statuses.get(id), row.archivedAt(),
                predecessors.getOrDefault(id, List.of()).stream().map(parent -> goalRef(goalRecords.get(parent)))
                    .toList(),
                successors.getOrDefault(id, List.of()).stream().map(child -> goalRef(goalRecords.get(child))).toList(),
                unmet);
        }).collect(Collectors.toMap(GoalRow::id, Function.identity()));
        return new References(foundGoals, foundPhases);
    }

    static DependencyGraph<Long> goalGraph(Collection<GoalPrecedence> edges) {
        return new DependencyGraph<>(edges.stream()
            .sorted(Comparator.comparingLong(GoalPrecedence::predecessorGoalId)
                .thenComparingLong(GoalPrecedence::successorGoalId))
            .collect(Collectors.groupingBy(GoalPrecedence::predecessorGoalId, LinkedHashMap::new,
                Collectors.mapping(GoalPrecedence::successorGoalId, Collectors.toList()))));
    }

    private static PreviewRefVO goalRef(GoalRecord goal) {
        return new PreviewRefVO(RefTargetType.GOAL, Long.toString(goal.id()), goal.name(), false);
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

    static List<PreviewRefVO> unmetPhaseRefs(DependencyGraph<Long> graph, long phaseId,
        Function<Long, Phase.Status> statuses, Function<Long, String> names) {
        return unmetPhaseIds(graph, phaseId, statuses).stream().map(id -> phaseRef(id, names.apply(id))).toList();
    }

    static PreviewRefVO phaseRef(long id, String name) {
        return new PreviewRefVO(RefTargetType.PHASE, Long.toString(id), name, false);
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
            .allMatch(phase -> PhaseTaskCount.status(phase.status(), counts.get(phase.id())) == Phase.Status.COMPLETED);
        return completed ? Status.COMPLETED : row.status();
    }

    public record References(Map<Long, GoalRow> goals, Map<Long, PhaseRow> phases) {
    }

    public record GoalRow(long id, String name, Status status, Long archivedAt, List<PreviewRefVO> predecessorGoals,
        List<PreviewRefVO> successorGoals, List<PreviewRefVO> unmetPredecessorGoals) {
        public List<String> predecessorGoalIds() {
            return predecessorGoals.stream().map(PreviewRefVO::id).toList();
        }

        public List<String> successorGoalIds() {
            return successorGoals.stream().map(PreviewRefVO::id).toList();
        }
    }

    public record PhaseRow(long id, long goalId, String name, Phase.Status status,
        List<PreviewRefVO> unmetPredecessorPhases) {
    }
}
