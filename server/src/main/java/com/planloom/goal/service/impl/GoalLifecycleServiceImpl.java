package com.planloom.goal.service.impl;

import com.planloom.goal.service.GoalLifecycleService;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalLifecycleCore;
import com.planloom.goal.service.GoalService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO.Outcome;
import com.planloom.goal.service.GoalLifecycleCore.Action;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GoalLifecycleServiceImpl implements GoalLifecycleService {
    private final GoalMapper mapper;
    private final GoalChangeSupport support;
    private final GoalLifecycleCore core;
    private final GoalService goals;
    private final Clock clock;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalWriteOutcomeVO goal(long id, Action action) {
        Goal goal = support.existingGoal(id);
        Goal.Status current = header(id).status();
        if (goal.archivedAt() != null) {
            throw GoalChangeSupport.goalConflict(current);
        }
        core.setGoalStatus(goal, action.goalStatus(current), clock.instant());
        return new GoalWriteOutcomeVO(Outcome.APPLIED, header(id));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalHeaderVO archive(long id, boolean archive) {
        Goal goal = support.existingGoal(id);
        Goal.Status current = header(id).status();
        boolean terminal = current == Goal.Status.CANCELLED || current == Goal.Status.COMPLETED;
        boolean archived = goal.archivedAt() != null;
        boolean cannotArchive = archive && !terminal;
        if (archive == archived || cannotArchive) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                "目标当前状态不允许此操作", problem -> problem.setCurrentStatus(current.name()));
        }
        Instant now = clock.instant();
        Long archivedAt = archive ? now.toEpochMilli() : null;
        mapper.updateGoalLifecycle(id, goal.status(), archivedAt, now.toEpochMilli());
        return header(id);
    }

    private GoalHeaderVO header(long id) {
        return goals.detail(id).goal();
    }

}
