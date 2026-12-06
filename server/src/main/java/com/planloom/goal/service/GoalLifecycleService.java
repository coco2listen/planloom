package com.planloom.goal.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import org.springframework.http.HttpStatus;

public interface GoalLifecycleService {
    public GoalWriteOutcomeVO goal(long id, Action action);

    public GoalHeaderVO archive(long id, boolean archive);

    enum Action {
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

        private static Goal.Status invalidGoal(Goal.Status from) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                "目标当前状态不允许此操作", problem -> problem.setCurrentStatus(from.name()));
        }
    }
}
