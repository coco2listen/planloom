package com.planloom.goal.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalCompletionService;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalCompletionController {
    private static final String ID_PATTERN = "[0-9]{1,19}";

    private final GoalCompletionService completion;

    @PostMapping("/goals/{goalId}/complete")
    public Result<GoalHeaderVO> completeGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {

        return Result.success(completion.complete(GoalChangeSupport.id(goalId)));
    }

    @PostMapping("/goals/{goalId}/undo-completion")
    public Result<GoalHeaderVO> undoGoalCompletion(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId) {

        return Result.success(completion.undo(GoalChangeSupport.id(goalId)));
    }
}
