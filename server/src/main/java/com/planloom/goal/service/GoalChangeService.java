package com.planloom.goal.service;

import com.planloom.goal.model.dto.ChangeGoalRouteDTO;
import com.planloom.goal.model.dto.SwitchPhaseDTO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.service.impl.GoalRouteServiceImpl;
import com.planloom.goal.service.impl.PhaseSwitchServiceImpl;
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
public class GoalChangeService {
    private final GoalService goals;
    private final GoalRouteServiceImpl routes;
    private final PhaseSwitchServiceImpl switches;
    private final Clock clock;

    @Transactional(rollbackFor = Exception.class)
    public GoalDetailVO route(long goalId, ChangeGoalRouteDTO input) {
        Instant now = clock.instant();
        routes.apply(goalId, input.edits(), now);
        return goals.detail(goalId);
    }

    @Transactional(rollbackFor = Exception.class)
    public GoalDetailVO switchPhase(long goalId, SwitchPhaseDTO input) {
        Instant now = clock.instant();
        List<Long> complete = ids(input.completePhaseIds());
        List<Long> start = ids(input.startPhaseIds());
        boolean empty = complete.isEmpty() && start.isEmpty();
        if (empty || complete.stream().anyMatch(start::contains)) {
            throw GoalChangeSupport.invalidReference("阶段切换须包含变化且同一阶段不可同时开始和完成");
        }
        switches.apply(goalId, complete, start, now);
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
