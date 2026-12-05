package com.planloom.goal.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.goal.model.dto.CreateMilestoneDTO;
import com.planloom.goal.model.dto.ChangeGoalRouteDTO;
import com.planloom.goal.model.dto.SwitchPhaseDTO;
import com.planloom.goal.model.dto.CreatePhaseDTO;
import com.planloom.goal.model.dto.UpdateGoalDTO;
import com.planloom.goal.model.dto.UpdateInfoDTO;
import com.planloom.goal.model.dto.UpdateMilestoneDTO;
import com.planloom.goal.model.dto.UpdatePhaseDTO;
import com.planloom.goal.model.vo.GoalUpdateResultVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.model.vo.PhaseVO;
import com.planloom.goal.service.GoalChangeService;
import com.planloom.goal.service.GoalEditService;
import com.planloom.goal.model.vo.GoalDetailVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalEditController {
    private final GoalEditService edits;

    private final GoalChangeService changes;

    @PostMapping("/goals/{goalId}/route-changes")
    public Result<GoalDetailVO> changeGoalRoute(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @Valid @RequestBody ChangeGoalRouteDTO input) {
        return Result.success(changes.route(id(goalId, "goalId"), input));
    }

    @PostMapping("/goals/{goalId}/phase-switches")
    public Result<GoalDetailVO> switchPhase(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @Valid @RequestBody SwitchPhaseDTO input) {
        return Result.success(changes.switchPhase(id(goalId, "goalId"), input));
    }

    @PatchMapping("/goals/{goalId}")
    public Result<GoalUpdateResultVO> updateGoal(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @Valid @RequestBody UpdateGoalDTO input) {

        return Result.success(edits.updateGoal(id(goalId, "goalId"), input));
    }

    @PostMapping("/goals/{goalId}/phases")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<PhaseVO> createPhase(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @Valid @RequestBody CreatePhaseDTO input) {

        return Result.success(edits.createPhase(id(goalId, "goalId"), input));
    }

    @PatchMapping("/phases/{phaseId}")
    public Result<PhaseVO> updatePhase(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String phaseId,
        @Valid @RequestBody UpdatePhaseDTO input) {

        return Result.success(edits.updatePhase(id(phaseId, "phaseId"), input));
    }

    @PatchMapping("/phases/{phaseId}/info")
    public Result<PhaseVO> updatePhaseInfo(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String phaseId,
        @Valid @RequestBody UpdateInfoDTO input) {

        return Result.success(edits.updatePhaseInfo(id(phaseId, "phaseId"), input));
    }

    @PostMapping("/goals/{goalId}/milestones")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<MilestoneVO> createMilestone(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @Valid @RequestBody CreateMilestoneDTO input) {

        return Result.success(edits.createMilestone(id(goalId, "goalId"), input));
    }

    @PatchMapping("/milestones/{milestoneId}")
    public Result<MilestoneWriteOutcomeVO> updateMilestone(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String milestoneId,
        @Valid @RequestBody UpdateMilestoneDTO input) {

        return Result.success(edits.updateMilestone(id(milestoneId, "milestoneId"), input));
    }

    @PatchMapping("/milestones/{milestoneId}/info")
    public Result<MilestoneVO> updateMilestoneInfo(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String milestoneId,
        @Valid @RequestBody UpdateInfoDTO input) {

        return Result.success(edits.updateMilestoneInfo(id(milestoneId, "milestoneId"), input));
    }

    private static long id(String value, String field) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "标识无效",
                problem -> problem.setFieldErrors(List.of(new FieldError(field, "标识无效"))));
        }
    }
}
