package com.planloom.goal.service;

import com.planloom.goal.model.vo.GoalHeaderVO.BlockReason;
import java.util.List;

public interface GoalDeletionService {
    public List<BlockReason> restrictions(long id);

    public void delete(long id);
}
