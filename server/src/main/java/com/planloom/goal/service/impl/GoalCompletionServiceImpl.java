package com.planloom.goal.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalCompletionService;
import com.planloom.goal.service.GoalLifecycleCore;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GoalCompletionServiceImpl implements GoalCompletionService {

    private final GoalChangeSupport support;

    private final GoalLifecycleCore lifecycle;

    private final GoalReadConverter views;

    private final BusinessDayService businessDays;

    private final Clock clock;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalHeaderVO complete(long id) {
        Instant now = clock.instant();
        Goal goal = support.existingGoal(id);
        if (goal.status() != Goal.Status.ACTIVE && goal.status() != Goal.Status.PAUSED) {
            throw transition(goal, "目标当前状态不允许确认完成");
        }
        return changeStatus(goal, Goal.Status.COMPLETED, now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalHeaderVO undo(long id) {
        Instant now = clock.instant();
        Goal goal = support.existingGoal(id);
        if (goal.status() != Goal.Status.COMPLETED) {
            throw transition(goal, "目标当前状态不允许撤销完成");
        }
        if (goal.archivedAt() != null) {
            throw transition(goal, "请先取消归档，再撤销完成");
        }
        return changeStatus(goal, Goal.Status.ACTIVE, now);
    }

    private GoalHeaderVO changeStatus(Goal goal, Goal.Status status, Instant now) {
        lifecycle.setGoalStatus(goal, status, now);
        return header(goal.id(), now);
    }

    private GoalHeaderVO header(long id, Instant now) {
        return views.header(support.existingGoal(id), businessDays.currentDate(now));
    }

    private static BusinessException transition(Goal goal, String message) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, message,
            problem -> problem.setCurrentStatus(goal.status().name()));
    }

}
