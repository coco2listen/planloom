package com.planloom.goal.service.impl;

import com.planloom.goal.mapper.GoalAttributionMapper;
import com.planloom.goal.mapper.GoalAttributionMapper.GoalRow;
import com.planloom.goal.mapper.GoalAttributionMapper.MilestoneRow;
import com.planloom.goal.mapper.GoalAttributionMapper.PhaseRow;
import com.planloom.goal.service.GoalAttributionService;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 读取任务归属需要的路线情况。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GoalAttributionServiceImpl implements GoalAttributionService {
    private final GoalAttributionMapper mapper;

    @Override
    public References references(Set<Long> goals, Set<Long> phases, Set<Long> milestones) {
        Map<Long, MilestoneRow> foundMilestones = milestones.isEmpty() ? Map.of()
            : mapper.milestones(milestones.toString()).stream()
                .collect(Collectors.toMap(MilestoneRow::id, Function.identity()));
        Set<Long> phaseIds = new HashSet<>(phases);
        foundMilestones.values().stream().map(MilestoneRow::phaseId).filter(Objects::nonNull).forEach(phaseIds::add);
        Map<Long, PhaseRow> foundPhases = phaseIds.isEmpty() ? Map.of() : mapper.phases(phaseIds.toString()).stream()
            .collect(Collectors.toMap(PhaseRow::id, Function.identity()));
        Map<Long, GoalRow> foundGoals = goals.isEmpty() ? Map.of() : mapper.goals(goals.toString()).stream()
            .collect(Collectors.toMap(GoalRow::id, Function.identity()));
        return new References(foundGoals, foundPhases, foundMilestones);
    }
}
