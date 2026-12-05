package com.planloom.goal.service.impl;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalAttributionMapper;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService.PhaseRow;
import com.planloom.goal.service.GoalAttributionService;
import java.util.Map;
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
    public References references(Set<Long> goals, Set<Long> phases) {
        Map<Long, PhaseRow> foundPhases = phases.isEmpty() ? Map.of() : mapper.phases(phases.toString()).stream()
            .collect(Collectors.toMap(PhaseRow::id, Function.identity()));
        Map<Long, GoalRow> foundGoals = goals.isEmpty() ? Map.of() : mapper.goals(goals.toString()).stream()
            .collect(Collectors.toMap(GoalRow::id, Function.identity()));
        return new References(foundGoals, foundPhases);
    }

    @Override
    public Map<Long, PreviewRefVO> previewReferences(Set<Long> ids) {
        Map<Long, PreviewRefVO> refs = references(ids, Set.of()).goals().values().stream()
            .collect(Collectors.toMap(GoalRow::id,
                row -> new PreviewRefVO(RefTargetType.GOAL, Long.toString(row.id()), row.name(), false)));
        return refs;
    }
}
