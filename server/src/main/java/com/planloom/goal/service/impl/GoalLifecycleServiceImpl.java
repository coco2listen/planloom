package com.planloom.goal.service.impl;

import com.planloom.goal.service.GoalLifecycleService;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalLifecycleCore;
import com.planloom.goal.service.GoalService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO.Outcome;
import com.planloom.goal.service.GoalLifecycleCore.Action;
import com.planloom.settings.service.BusinessDayService;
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
    private final GoalReadConverter views;
    private final GoalService goals;
    private final BusinessDayService businessDays;
    private final Clock clock;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalWriteOutcomeVO goal(long id, Action action) {
        Goal goal = support.existingGoal(id);
        core.setGoalStatus(goal, action.goalStatus(goal.status()), clock.instant());
        return new GoalWriteOutcomeVO(Outcome.APPLIED, header(id));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public MilestoneWriteOutcomeVO milestone(long id, Action action) {
        Milestone milestone = support.existingMilestone(id);
        support.requireGoal(milestone.goalId());
        core.setMilestoneStatus(milestone, action.milestoneStatus(milestone.status()), clock.instant());
        return MilestoneWriteOutcomeVO.applied(goals.milestone(milestone.goalId(), milestone.id()));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalHeaderVO archive(long id, boolean archive) {
        Goal goal = support.existingGoal(id);
        boolean terminal = goal.status() == Goal.Status.CANCELLED || goal.status() == Goal.Status.COMPLETED;
        boolean archived = goal.archivedAt() != null;
        if (!terminal || archive == archived) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                "目标当前状态不允许此操作", problem -> problem.setCurrentStatus(goal.status().name()));
        }
        Instant now = clock.instant();
        long version = goal.version() + 1;
        Long archivedAt = archive ? now.toEpochMilli() : null;
        mapper.updateGoalLifecycle(id, goal.status(), archivedAt, version, now.toEpochMilli());
        return header(id);
    }

    private GoalHeaderVO header(long id) {
        return views.header(support.existingGoal(id), businessDays.today());
    }

}
