package com.planloom.goal.service;

import com.planloom.goal.model.dto.CreateGoalDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.vo.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.model.vo.GoalListVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.PhaseVO;

public interface GoalService {
    public GoalCreatedVO create(CreateGoalDTO input);

    public GoalDetailVO detail(long id);

    public MilestoneVO milestone(long goal, long milestone);

    public PhaseVO phase(long goal, long phase);

    public GoalListVO list(GoalListQueryDTO filters);
}
