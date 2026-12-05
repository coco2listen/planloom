package com.planloom.goal.service.impl;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.OutcomeEvidenceReadService.Check;
import com.planloom.goal.service.OutcomeEvidenceReadService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class PhaseSwitchServiceImpl {
    private final GoalMapper mapper;
    private final GoalChangeSupport support;
    private final OutcomeEvidenceReadService evidence;

    public void apply(long targetId, List<Long> completeIds, List<Long> startIds, Instant now) {
        Goal goal = support.requireGoal(targetId);
        Map<Long, Phase> phases = mapper.phases(targetId).stream()
            .collect(Collectors.toMap(Phase::id, Function.identity()));
        List<Phase> complete = selected(phases, completeIds, Phase.Status.IN_PROGRESS);
        List<Phase> start = selected(phases, startIds, Phase.Status.NOT_STARTED);
        List<PhasePrecedence> relevantEdges = mapper.precedences(targetId).stream()
            .filter(edge -> startIds.contains(edge.successorPhaseId())).toList();
        for (PhasePrecedence edge : relevantEdges) {
            Phase predecessor = phases.get(edge.predecessorPhaseId());
            boolean skipped = predecessor.status() == Phase.Status.CANCELLED && predecessor.skipConfirmedAt() != null;
            if (!completeIds.contains(predecessor.id()) && predecessor.status() != Phase.Status.COMPLETED
                && !skipped) {
                throw GoalChangeSupport.invalidTransition("直接前驱尚未完成或经确认跳过：" + predecessor.name());
            }
        }
        if (goal.status() != Goal.Status.ACTIVE) {
            throw GoalChangeSupport.goalConflict(goal);
        }
        Map<Long, List<Check>> checks = evidence.forPhases(completeIds);
        List<PreviewRefVO> missing = OutcomeEvidenceReadService.missing(
            checks.values().stream().flatMap(List::stream).toList());
        if (!missing.isEmpty()) {
            throw OutcomeEvidenceReadService.incomplete(missing);
        }
        long time = now.toEpochMilli();
        complete.forEach(phase -> support.setPhaseStatus(phase, Phase.Status.COMPLETED, false, time));
        start.forEach(phase -> support.setPhaseStatus(phase, Phase.Status.IN_PROGRESS, false, time));
    }

    private static List<Phase> selected(Map<Long, Phase> phases, List<Long> ids, Phase.Status expected) {
        return ids.stream().map(id -> {
            Phase phase = phases.get(id);
            if (phase == null) {
                throw GoalChangeSupport.invalidReference("阶段不属于当前目标");
            }
            if (phase.status() != expected) {
                throw GoalChangeSupport.invalidTransition("阶段状态已不允许切换：" + phase.name());
            }
            return phase;
        }).toList();
    }

}
