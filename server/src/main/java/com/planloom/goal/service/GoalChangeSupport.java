package com.planloom.goal.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.GoalMapper.PhaseTaskCount;
import com.planloom.goal.model.entity.Goal;
import java.util.Collection;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GoalChangeSupport {
    private final GoalMapper mapper;

    public Map<Long, PhaseTaskCount> phaseTaskCounts(Collection<Long> phaseIds) {
        return phaseIds.isEmpty() ? Map.of() : mapper.phaseTaskCounts(phaseIds.toString()).stream()
            .collect(Collectors.toMap(PhaseTaskCount::phaseId, Function.identity()));
    }

    public Goal requireGoal(long id) {
        Goal goal = existingGoal(id);
        if (goal.status() == Goal.Status.CANCELLED) {
            throw goalConflict(goal);
        }
        return goal;
    }

    public Goal existingGoal(long id) {
        Goal goal = mapper.selectActiveById(id);
        if (goal == null) {
            throw missing();
        }
        return goal;
    }

    public static BusinessException goalConflict(Goal goal) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.GOAL_STATUS_CONFLICT, "目标当前状态不允许此操作",
            problem -> problem.setGoalStatus(goal.status().name()));
    }

    public static BusinessException invalidTransition(String detail) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, detail);
    }

    public static BusinessException invalidReference(String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, detail);
    }

    public static long id(String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw invalidReference("引用标识无效");
        }
    }

    public static PreviewRefVO ref(RefTargetType type, long id, String name) {
        return new PreviewRefVO(type, Long.toString(id), name, false);
    }

    private BusinessException missing() {
        return new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到该对象");
    }
}
