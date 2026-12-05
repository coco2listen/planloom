package com.planloom.goal.service.impl;

import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.GoalMapper.PhaseTaskCount;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.service.GoalChangeSupport;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class PhaseSwitchServiceImpl {
    private final GoalMapper mapper;
    private final GoalChangeSupport support;

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void apply(long goalId, List<Long> ids, Instant now) {
        Goal goal = support.requireGoal(goalId);
        if (goal.status() != Goal.Status.ACTIVE || goal.archivedAt() != null) {
            throw GoalChangeSupport.goalConflict(goal);
        }
        Map<Long, Phase> phases = mapper.phases(goalId).stream()
            .collect(Collectors.toMap(Phase::id, Function.identity()));
        Map<Long, PhaseTaskCount> counts = mapper.phaseTaskCounts(phases.keySet().toString()).stream()
            .collect(Collectors.toMap(PhaseTaskCount::phaseId, Function.identity()));
        List<PhasePrecedence> edges = mapper.precedences(goalId);
        for (long id : ids) {
            Phase phase = phases.get(id);
            if (phase == null || GoalReadConverter.effectiveStatus(phase, counts.get(id)) != Phase.Status.NOT_STARTED) {
                throw GoalChangeSupport.invalidTransition("只能开始本目标下尚未开始且未完成的阶段");
            }
            for (PhasePrecedence edge : edges) {
                if (edge.successorPhaseId() == id && GoalReadConverter.effectiveStatus(
                    phases.get(edge.predecessorPhaseId()),
                    counts.get(edge.predecessorPhaseId())) != Phase.Status.COMPLETED) {
                    throw GoalChangeSupport.invalidTransition("前置阶段尚未完成");
                }
            }
            mapper.updatePhaseStatus(new Phase(phase.id(), goalId, phase.name(), phase.description(),
                phase.expectedDate(), Phase.Status.IN_PROGRESS, phase.displayOrder(), phase.createdAt(),
                now.toEpochMilli()));
        }
    }
}
