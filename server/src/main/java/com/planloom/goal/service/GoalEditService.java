package com.planloom.goal.service;

import com.planloom.goal.model.dto.CreateMilestoneDTO;
import com.planloom.goal.model.dto.CreatePhaseDTO;
import com.planloom.goal.model.dto.UpdateGoalDTO;
import com.planloom.goal.model.dto.UpdateInfoDTO;
import com.planloom.goal.model.dto.UpdateMilestoneDTO;
import com.planloom.goal.model.dto.UpdatePhaseDTO;
import com.planloom.goal.model.vo.GoalUpdateResultVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.PhaseVO;

/** 目标、阶段与里程碑的普通写入。 */
public interface GoalEditService {
    public GoalUpdateResultVO updateGoal(long goalId, UpdateGoalDTO input, String key, boolean mcp);
    public PhaseVO createPhase(long goalId, CreatePhaseDTO input, String key);

    public PhaseVO updatePhase(long phaseId, UpdatePhaseDTO input, String key);

    public PhaseVO updatePhaseInfo(long phaseId, UpdateInfoDTO input, String key);

    public MilestoneVO createMilestone(long goalId, CreateMilestoneDTO input, String key);

    public MilestoneVO updateMilestone(long milestoneId, UpdateMilestoneDTO input, String key);

    public MilestoneVO updateMilestoneInfo(long milestoneId, UpdateInfoDTO input, String key);
}
