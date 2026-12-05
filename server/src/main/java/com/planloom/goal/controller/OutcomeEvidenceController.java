package com.planloom.goal.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.model.dto.RecordEvidenceDTO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.OutcomeConditionVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.OutcomeEvidenceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class OutcomeEvidenceController {
    private static final String ID_PATTERN = "[0-9]{1,19}";
    private final OutcomeEvidenceService evidence;

    @PutMapping("/outcome-conditions/{conditionId}/evidence")
    public Result<OutcomeConditionVO> recordOutcomeEvidence(
        @PathVariable @Pattern(regexp = ID_PATTERN) String conditionId,
        @Valid @RequestBody RecordEvidenceDTO input) {

        return Result.success(evidence.record(GoalChangeSupport.id(conditionId), input));
    }

    @PostMapping("/outcome-conditions/{conditionId}/evidence/withdraw")
    public Result<OutcomeConditionVO> withdrawOutcomeEvidence(
        @PathVariable @Pattern(regexp = ID_PATTERN) String conditionId) {

        return Result.success(evidence.withdraw(GoalChangeSupport.id(conditionId)));
    }

    @PostMapping("/milestones/{milestoneId}/achieve")
    public Result<MilestoneVO> achieveMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId) {

        return Result.success(evidence.achievement(GoalChangeSupport.id(milestoneId), false));
    }

    @PostMapping("/milestones/{milestoneId}/undo-achievement")
    public Result<MilestoneVO> undoMilestoneAchievement(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId) {

        return Result.success(evidence.achievement(GoalChangeSupport.id(milestoneId), true));
    }
}
