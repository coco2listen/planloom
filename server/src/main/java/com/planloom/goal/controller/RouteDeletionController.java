package com.planloom.goal.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.RouteDeletionService;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class RouteDeletionController {
    private static final String ID_PATTERN = "[0-9]{1,19}";
    private final RouteDeletionService deletion;

    @DeleteMapping("/phases/{phaseId}")
    public Result<Void> deletePhase(
        @PathVariable @Pattern(regexp = ID_PATTERN) String phaseId) {

        deletion.deletePhase(GoalChangeSupport.id(phaseId));
        return Result.success(null);
    }

    @DeleteMapping("/milestones/{milestoneId}")
    public Result<Void> deleteMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId) {

        deletion.deleteMilestone(GoalChangeSupport.id(milestoneId));
        return Result.success(null);
    }
}
