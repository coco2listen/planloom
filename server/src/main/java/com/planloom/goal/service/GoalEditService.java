package com.planloom.goal.service;

import com.planloom.goal.model.dto.CreatePhaseDTO;
import com.planloom.goal.model.dto.UpdateGoalDTO;
import com.planloom.goal.model.dto.UpdatePhaseDTO;
import com.planloom.goal.model.vo.GoalUpdateResultVO;
import com.planloom.goal.model.vo.PhaseVO;

public interface GoalEditService {
    public GoalUpdateResultVO updateGoal(long goalId, UpdateGoalDTO input);

    public PhaseVO createPhase(long goalId, CreatePhaseDTO input);

    public PhaseVO updatePhase(long phaseId, UpdatePhaseDTO input);

}
