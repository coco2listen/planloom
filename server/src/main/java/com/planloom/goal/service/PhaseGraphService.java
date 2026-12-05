package com.planloom.goal.service;

import com.planloom.common.DependencyGraph;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.GoalMapper.PhaseTaskCount;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 阶段关系在调用方的写事务中按完整变更后图校验。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class PhaseGraphService {
    private final GoalMapper mapper;
    private final GoalChangeSupport support;

    /**
     * 校验完整变更后图并写入新增关系。
     *
     * @param goalId 目标标识
     * @param added 新增阶段关系
     * @throws BusinessException 阶段关系成环时
     */
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void addPrecedences(long goalId, List<PhasePrecedence> added) {
        updatePrecedences(goalId, added, List.of());
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void updatePrecedences(long goalId, List<PhasePrecedence> added, List<PhasePrecedence> removed) {
        if (added.isEmpty() && removed.isEmpty()) {
            return;
        }
        checkPrecedenceCycle(goalId, added, removed);
        if (!added.isEmpty()) {
            checkStartedSuccessors(goalId, added);
        }
        removed.forEach(mapper::deletePrecedence);
        added.forEach(mapper::insertPrecedence);
    }

    private void checkPrecedenceCycle(long goalId, List<PhasePrecedence> added, List<PhasePrecedence> removed) {
        Set<PhasePrecedence> edges = new LinkedHashSet<>(mapper.precedences(goalId));
        edges.removeAll(removed);
        edges.addAll(added);
        Map<Long, List<Long>> outgoing = new LinkedHashMap<>();
        edges.stream().sorted(Comparator.comparingLong(PhasePrecedence::predecessorPhaseId)
            .thenComparingLong(PhasePrecedence::successorPhaseId))
            .forEach(edge -> outgoing.computeIfAbsent(edge.predecessorPhaseId(), key -> new ArrayList<>())
                .add(edge.successorPhaseId()));
        new DependencyGraph<>(outgoing).cycle().ifPresent(path -> {
            throw cycleError(path);
        });
    }

    private void checkStartedSuccessors(long goalId, List<PhasePrecedence> added) {
        Map<Long, Phase> phases = mapper.phases(goalId).stream()
            .collect(Collectors.toMap(Phase::id, Function.identity()));
        Map<Long, PhaseTaskCount> counts = support.phaseTaskCounts(phases.keySet());
        for (PhasePrecedence edge : added) {
            Phase successor = phases.get(edge.successorPhaseId());
            Phase predecessor = phases.get(edge.predecessorPhaseId());
            Phase.Status successorStatus = PhaseTaskCount.status(successor, counts.get(successor.id()));
            boolean started = successorStatus == Phase.Status.IN_PROGRESS || successorStatus == Phase.Status.COMPLETED;
            if (started && !PhaseTaskCount.status(predecessor, counts.get(predecessor.id())).satisfiesPrecedence()) {
                throw GoalChangeSupport.invalidReference("不能为已开始的阶段新增未满足的前驱");
            }
        }
    }

    private static BusinessException cycleError(List<Long> cycle) {
        GraphViolation violation = new GraphViolation(GraphViolation.Relation.PHASE_PRECEDENCE,
            GraphViolation.Kind.CYCLE, cycle.stream().map(String::valueOf).toList());
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
            "阶段先后关系存在环", problem -> problem.setGraphViolation(violation));
    }
}
