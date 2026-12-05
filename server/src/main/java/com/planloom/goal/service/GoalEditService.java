package com.planloom.goal.service;

import com.planloom.goal.model.dto.CreateMilestoneDTO;
import com.planloom.goal.model.dto.CreatePhaseDTO;
import com.planloom.goal.model.dto.UpdateGoalDTO;
import com.planloom.goal.model.dto.UpdateInfoDTO;
import com.planloom.goal.model.dto.UpdateMilestoneDTO;
import com.planloom.goal.model.dto.UpdatePhaseDTO;
import com.planloom.goal.model.vo.GoalUpdateResultVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.model.vo.PhaseVO;

public interface GoalEditService {
    public GoalUpdateResultVO updateGoal(long goalId, UpdateGoalDTO input);

    public PhaseVO createPhase(long goalId, CreatePhaseDTO input);

    public PhaseVO updatePhase(long phaseId, UpdatePhaseDTO input);

    public PhaseVO updatePhaseInfo(long phaseId, UpdateInfoDTO input);

    public MilestoneVO createMilestone(long goalId, CreateMilestoneDTO input);

    public MilestoneWriteOutcomeVO updateMilestone(long milestoneId, UpdateMilestoneDTO input);

    public MilestoneVO updateMilestoneInfo(long milestoneId, UpdateInfoDTO input);
}
