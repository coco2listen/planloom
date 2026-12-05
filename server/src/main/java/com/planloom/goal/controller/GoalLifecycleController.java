package com.planloom.goal.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalLifecycleCore.Action;
import com.planloom.goal.service.GoalLifecycleService;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalLifecycleController {
    private static final String ID_PATTERN = "[0-9]{1,19}";

    private final GoalLifecycleService lifecycle;

    @PostMapping("/goals/{goalId}/pause")
    public Result<GoalWriteOutcomeVO> pauseGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(lifecycle.goal(GoalChangeSupport.id(goalId), Action.PAUSE));
    }

    @PostMapping("/goals/{goalId}/resume")
    public Result<GoalWriteOutcomeVO> resumeGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(lifecycle.goal(GoalChangeSupport.id(goalId), Action.RESUME));
    }

    @PostMapping("/goals/{goalId}/cancel")
    public Result<GoalWriteOutcomeVO> cancelGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(lifecycle.goal(GoalChangeSupport.id(goalId), Action.CANCEL));
    }

    @PostMapping("/milestones/{milestoneId}/pause")
    public Result<MilestoneWriteOutcomeVO> pauseMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId) {
        return Result.success(lifecycle.milestone(GoalChangeSupport.id(milestoneId), Action.PAUSE));
    }

    @PostMapping("/milestones/{milestoneId}/resume")
    public Result<MilestoneWriteOutcomeVO> resumeMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId) {
        return Result.success(lifecycle.milestone(GoalChangeSupport.id(milestoneId), Action.RESUME));
    }

    @PostMapping("/milestones/{milestoneId}/cancel")
    public Result<MilestoneWriteOutcomeVO> cancelMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId) {
        return Result.success(lifecycle.milestone(GoalChangeSupport.id(milestoneId), Action.CANCEL));
    }

    @PostMapping("/goals/{goalId}/archive")
    public Result<GoalHeaderVO> archiveGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(lifecycle.archive(GoalChangeSupport.id(goalId), true));
    }

    @PostMapping("/goals/{goalId}/unarchive")
    public Result<GoalHeaderVO> unarchiveGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {
        return Result.success(lifecycle.archive(GoalChangeSupport.id(goalId), false));
    }

}
