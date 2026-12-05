package com.planloom.goal.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Goal;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GoalLifecycleCore {
    private final GoalMapper mapper;

    public void setGoalStatus(Goal goal, Goal.Status to, Instant now) {
        mapper.updateGoalLifecycle(goal.id(), to, goal.archivedAt(), now.toEpochMilli());
    }

    public enum Action {
        PAUSE,
        RESUME,
        CANCEL;

        public Goal.Status goalStatus(Goal.Status from) {
            return switch (this) {
                case PAUSE -> from == Goal.Status.ACTIVE ? Goal.Status.PAUSED : invalidGoal(from);
                case RESUME -> from == Goal.Status.PAUSED ? Goal.Status.ACTIVE : invalidGoal(from);
                case CANCEL -> from == Goal.Status.ACTIVE || from == Goal.Status.PAUSED
                    ? Goal.Status.CANCELLED : invalidGoal(from);
            };
        }

        private static BusinessException transition(String message, String from) {
            return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, message,
                problem -> problem.setCurrentStatus(from));
        }

        private static Goal.Status invalidGoal(Goal.Status from) {
            throw transition("目标当前状态不允许此操作", from.name());
        }

    }
}
