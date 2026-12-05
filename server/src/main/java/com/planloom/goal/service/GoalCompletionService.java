package com.planloom.goal.service;

import com.planloom.goal.model.vo.GoalHeaderVO;

public interface GoalCompletionService {
    public GoalHeaderVO complete(long id);

    public GoalHeaderVO undo(long id);
}
