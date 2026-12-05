package com.planloom.goal.service.impl;

import com.planloom.goal.model.dto.ChangeGoalRouteDTO;
import com.planloom.goal.model.dto.SwitchPhaseDTO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.service.GoalChangeService;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalService;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GoalChangeServiceImpl implements GoalChangeService {
    private final GoalService goals;
    private final GoalRouteChanges routes;
    private final PhaseSwitches switches;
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
        switches.apply(goalId, start, now);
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
