package com.planloom.goal.controller;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.goal.model.dto.RecordEvidenceDTO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.OutcomeConditionVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.OutcomeEvidenceService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Web 记录成果证明与确认里程碑达成的入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class OutcomeEvidenceController {
    private static final String ID_PATTERN = "[0-9]{1,19}";
    private final OutcomeEvidenceService evidence;

    @Operation(summary = "记录或重新记录成果证明",
        description = "Web only. At most one current evidence per condition: re-recording withdraws the old one and creates the new one in the same transaction (ticket 49 Q13). Never changes milestone or phase status.")
    @PutMapping("/outcome-conditions/{conditionId}/evidence")
    public Result<OutcomeConditionVO> recordOutcomeEvidence(
        @PathVariable @Pattern(regexp = ID_PATTERN) String conditionId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody RecordEvidenceDTO input) {

        return Result.success(evidence.record(GoalChangeSupport.id(conditionId), input, key));
    }

    @Operation(summary = "撤回成果证明", description = "Web only. Sets withdrawn_at; never deletes.")
    @PostMapping("/outcome-conditions/{conditionId}/evidence/withdraw")
    public Result<OutcomeConditionVO> withdrawOutcomeEvidence(
        @PathVariable @Pattern(regexp = ID_PATTERN) String conditionId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(evidence.withdraw(GoalChangeSupport.id(conditionId), input, key));
    }

    @Operation(summary = "确认里程碑达成",
        description = "Web only, from NOT_ACHIEVED or PAUSED. Every active condition must have valid evidence, re-checked in the write transaction (05 Q5.7).")
    @PostMapping("/milestones/{milestoneId}/achieve")
    public Result<MilestoneVO> achieveMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(evidence.achievement(GoalChangeSupport.id(milestoneId), input, key, false));
    }

    @Operation(summary = "纠正里程碑达成",
        description = "Web only. Back to NOT_ACHIEVED (ticket 49 Q12); phases are not rolled back.")
    @PostMapping("/milestones/{milestoneId}/undo-achievement")
    public Result<MilestoneVO> undoMilestoneAchievement(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(evidence.achievement(GoalChangeSupport.id(milestoneId), input, key, true));
    }
}
