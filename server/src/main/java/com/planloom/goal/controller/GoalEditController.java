package com.planloom.goal.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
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
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 目标路线的普通写入入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalEditController {
    private final GoalEditService edits;

    private final GoalChangeService changes;

    @McpTool(value = "change_goal_route", mcpOnly = true)
    @Operation(summary = "提议重大路线变更")
    @PostMapping("/goals/{goalId}/route-changes")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Result<PendingChangeVO> changeGoalRoute(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody ChangeGoalRouteDTO input) {
        return Result.pending(changes.route(id(goalId, "goalId"), input, key));
    }

    @McpTool(value = "switch_phase", mcpOnly = true)
    @Operation(summary = "提议阶段切换")
    @PostMapping("/goals/{goalId}/phase-switches")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Result<PendingChangeVO> switchPhase(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody SwitchPhaseDTO input) {
        return Result.pending(changes.switchPhase(id(goalId, "goalId"), input, key));
    }

    @McpTool("update_goal")
    @Operation(summary = "修改目标属性",
        description = "Ordinary goal properties (05 Q12); merges by field against field revisions. The completion criteria of a completed goal are locked. A cancelled goal keeps editable properties (ticket 49 Q23).")
    @PatchMapping("/goals/{goalId}")
    public Result<GoalUpdateResultVO> updateGoal(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateGoalDTO input,
        HttpServletRequest request) {

        return Result.success(edits.updateGoal(id(goalId, "goalId"), input, key, SecurityConfig.isMcp(request)));
    }

    @McpTool(value = "create_phase", mcpOnly = true)
    @Operation(summary = "新增未开始阶段",
        description = "MCP only. Appends a not-started phase after existing phases without changing existing relations (ticket 49 Q2); checked with recursive CTEs.")
    @PostMapping("/goals/{goalId}/phases")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<PhaseVO> createPhase(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreatePhaseDTO input) {

        return Result.success(edits.createPhase(id(goalId, "goalId"), input, key));
    }

    @McpTool(value = "update_phase", mcpOnly = true)
    @Operation(summary = "修改阶段（普通部分）",
        description = "MCP only. Name, description and the exit conditions of a not-started phase. Major parts are refused as a whole with 422 ROUTE_CHANGE_REQUIRED (ticket 49 Q6).")
    @PatchMapping("/phases/{phaseId}")
    public Result<PhaseVO> updatePhase(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String phaseId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdatePhaseDTO input) {

        return Result.success(edits.updatePhase(id(phaseId, "phaseId"), input, key));
    }

    @Operation(summary = "修改阶段名称与说明", description = "Web only (ticket 15 Q30 split).")
    @PatchMapping("/phases/{phaseId}/info")
    public Result<PhaseVO> updatePhaseInfo(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String phaseId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateInfoDTO input) {

        return Result.success(edits.updatePhaseInfo(id(phaseId, "phaseId"), input, key));
    }

    @McpTool(value = "create_milestone", mcpOnly = true)
    @Operation(summary = "新建里程碑", description = "MCP only. Does not change the goal version.")
    @PostMapping("/goals/{goalId}/milestones")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<MilestoneVO> createMilestone(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreateMilestoneDTO input) {

        return Result.success(edits.createMilestone(id(goalId, "goalId"), input, key));
    }

    @McpTool(value = "update_milestone", mcpOnly = true)
    @Operation(summary = "修改里程碑（含预计时间）",
        description = "MCP only. Advancing or first setting the expected date applies (200); postponing or clearing it creates a MILESTONE_POSTPONE pending change (202) and must be the only business field (ticket 49 Q17). Condition edits are allowed only while the milestone phase has not started; other major parts are 422 ROUTE_CHANGE_REQUIRED.")
    @PatchMapping("/milestones/{milestoneId}")
    public ResponseEntity<Result<MilestoneWriteOutcomeVO>> updateMilestone(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String milestoneId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateMilestoneDTO input) {

        MilestoneWriteOutcomeVO result = edits.updateMilestone(id(milestoneId, "milestoneId"), input, key);
        return result.outcome() == MilestoneWriteOutcomeVO.Outcome.PENDING_CHANGE
            ? ResponseEntity.status(HttpStatus.ACCEPTED).body(Result.pending(result))
            : ResponseEntity.ok(Result.success(result));
    }

    @Operation(summary = "修改里程碑名称与说明", description = "Web only (ticket 15 Q30 split).")
    @PatchMapping("/milestones/{milestoneId}/info")
    public Result<MilestoneVO> updateMilestoneInfo(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String milestoneId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateInfoDTO input) {

        return Result.success(edits.updateMilestoneInfo(id(milestoneId, "milestoneId"), input, key));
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
