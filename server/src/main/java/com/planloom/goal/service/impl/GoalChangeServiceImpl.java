package com.planloom.goal.service.impl;

import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.GoalMapper.PhaseTaskCount;
import com.planloom.goal.model.dto.ChangeGoalRouteDTO;
import com.planloom.goal.model.dto.SwitchPhaseDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.service.GoalChangeService;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalService;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GoalChangeServiceImpl implements GoalChangeService {
    private final GoalMapper mapper;
    private final GoalChangeSupport support;
    private final GoalService goals;
    private final GoalRouteChanges routes;
    private final Clock clock;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public GoalDetailVO route(long goalId, ChangeGoalRouteDTO input) {
        Instant now = clock.instant();
        routes.apply(goalId, input.edits(), now);
        return goals.detail(goalId);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public GoalDetailVO switchPhase(long goalId, SwitchPhaseDTO input) {
        Instant now = clock.instant();
        List<Long> start = ids(input.startPhaseIds());
        if (start.isEmpty()) {
            throw GoalChangeSupport.invalidReference("请指定需要开始的阶段");
        }
        Goal goal = support.requireGoal(goalId);
        if (goal.status() != Goal.Status.ACTIVE || goal.archivedAt() != null) {
            throw support.conflict(goal);
        }
        Map<Long, Phase> phases = mapper.phases(goalId).stream()
            .collect(Collectors.toMap(Phase::id, Function.identity()));
        Map<Long, PhaseTaskCount> counts = support.phaseTaskCounts(phases.keySet());
        List<PhasePrecedence> edges = mapper.precedences(goalId);
        for (long id : start) {
            Phase phase = phases.get(id);
            if (phase == null || PhaseTaskCount.status(phase, counts.get(id)) != Phase.Status.NOT_STARTED) {
                throw GoalChangeSupport.invalidTransition("只能开始本目标下尚未开始且未完成的阶段");
            }
            for (PhasePrecedence edge : edges) {
                if (edge.successorPhaseId() == id && !PhaseTaskCount.status(
                    phases.get(edge.predecessorPhaseId()),
                    counts.get(edge.predecessorPhaseId())).satisfiesPrecedence()) {
                    throw GoalChangeSupport.invalidTransition("前置阶段尚未完成");
                }
            }
            mapper.updatePhaseStatus(new Phase(phase.id(), goalId, phase.name(), phase.description(),
                phase.expectedDate(), Phase.Status.IN_PROGRESS, phase.displayOrder(), phase.createdAt(),
                now.toEpochMilli()));
        }
        return goals.detail(goalId);
    }

    private static List<Long> ids(List<String> values) {
        List<Long> mapped = values.stream().filter(Objects::nonNull).map(GoalChangeSupport::id).sorted().toList();
        if (new HashSet<>(mapped).size() != values.size()) {
            throw GoalChangeSupport.invalidReference("阶段标识不可重复");
        }
        return mapped;
    }
}
