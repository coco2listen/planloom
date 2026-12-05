package com.planloom.goal.service;

import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.service.GoalLifecycleCore.Action;

public interface GoalLifecycleService {
    public GoalWriteOutcomeVO goal(long id, Action action);

    public MilestoneWriteOutcomeVO milestone(long id, Action action);

    public GoalHeaderVO archive(long id, boolean archive);
}
