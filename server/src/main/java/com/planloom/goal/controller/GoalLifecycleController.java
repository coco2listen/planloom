package com.planloom.goal.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalLifecycleService;
import com.planloom.goal.service.GoalLifecycleService.Action;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/goals/{goalId}")
@RequiredArgsConstructor
public class GoalLifecycleController {
    private static final String ID_PATTERN = "[0-9]{1,19}";

    private final GoalLifecycleService lifecycle;

    @PostMapping("/pause")
    public Result<GoalWriteOutcomeVO> pauseGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {

        return Result.success(lifecycle.goal(GoalChangeSupport.id(goalId), Action.PAUSE));
    }

    @PostMapping("/resume")
    public Result<GoalWriteOutcomeVO> resumeGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {

        return Result.success(lifecycle.goal(GoalChangeSupport.id(goalId), Action.RESUME));
    }

    @PostMapping("/cancel")
    public Result<GoalWriteOutcomeVO> cancelGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {

        return Result.success(lifecycle.goal(GoalChangeSupport.id(goalId), Action.CANCEL));
    }

    @PostMapping("/archive")
    public Result<GoalHeaderVO> archiveGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {

        return Result.success(lifecycle.archive(GoalChangeSupport.id(goalId), true));
    }

    @PostMapping("/unarchive")
    public Result<GoalHeaderVO> unarchiveGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {

        return Result.success(lifecycle.archive(GoalChangeSupport.id(goalId), false));
    }

}
