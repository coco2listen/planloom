package com.planloom.goal.service;

import com.planloom.goal.model.dto.CreateGoalDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.vo.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.model.vo.GoalListVO;

/** 目标路线创建与聚合读取。 */
public interface GoalService {
    GoalCreatedVO create(CreateGoalDTO input, String key);

    GoalDetailVO detail(long id, boolean mcp);

    GoalListVO list(GoalListQueryDTO filters);
}
