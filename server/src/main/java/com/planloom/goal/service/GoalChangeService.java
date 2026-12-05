package com.planloom.goal.service;

import com.planloom.goal.model.dto.ChangeGoalRouteDTO;
import com.planloom.goal.model.dto.SwitchPhaseDTO;
import com.planloom.goal.model.vo.GoalDetailVO;

public interface GoalChangeService {
    public GoalDetailVO route(long goalId, ChangeGoalRouteDTO input);

    public GoalDetailVO switchPhase(long goalId, SwitchPhaseDTO input);
}
