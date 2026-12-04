package com.planloom.goal.controller;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.goal.model.dto.MajorActionDTO;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalStatusImpactVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.MilestoneStatusImpactVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalLifecycleCore.Action;
import com.planloom.goal.service.GoalLifecycleService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 目标及里程碑状态操作的 HTTP 入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalLifecycleController {
    private static final String ID_PATTERN = "[0-9]{1,19}";

    private final GoalLifecycleService lifecycle;

    @Operation(summary = "预览暂停目标")
    @PostMapping("/goals/{goalId}/pause/preview")
    public Result<GoalStatusImpactVO> previewGoalPause(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @Valid @RequestBody VersionedActionDTO input) {
        return Result.success(lifecycle.previewGoal(GoalChangeSupport.id(goalId), Action.PAUSE, input));
    }

    @McpTool("pause_goal")
    @Operation(summary = "暂停目标")
    @PostMapping("/goals/{goalId}/pause")
    public ResponseEntity<Result<GoalWriteOutcomeVO>> pauseGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody MajorActionDTO input,
        HttpServletRequest request) {
        boolean mcp = SecurityConfig.isMcp(request);
        return outcome(lifecycle.goal(GoalChangeSupport.id(goalId), Action.PAUSE, input, key, mcp), mcp);
    }

    @Operation(summary = "预览恢复目标")
    @PostMapping("/goals/{goalId}/resume/preview")
    public Result<GoalStatusImpactVO> previewGoalResume(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @Valid @RequestBody VersionedActionDTO input) {
        return Result.success(lifecycle.previewGoal(GoalChangeSupport.id(goalId), Action.RESUME, input));
    }

    @McpTool("resume_goal")
    @Operation(summary = "恢复目标")
    @PostMapping("/goals/{goalId}/resume")
    public ResponseEntity<Result<GoalWriteOutcomeVO>> resumeGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody MajorActionDTO input,
        HttpServletRequest request) {
        boolean mcp = SecurityConfig.isMcp(request);
        return outcome(lifecycle.goal(GoalChangeSupport.id(goalId), Action.RESUME, input, key, mcp), mcp);
    }

    @Operation(summary = "预览取消目标")
    @PostMapping("/goals/{goalId}/cancel/preview")
    public Result<GoalStatusImpactVO> previewGoalCancel(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @Valid @RequestBody VersionedActionDTO input) {
        return Result.success(lifecycle.previewGoal(GoalChangeSupport.id(goalId), Action.CANCEL, input));
    }

    @McpTool("cancel_goal")
    @Operation(summary = "取消目标")
    @PostMapping("/goals/{goalId}/cancel")
    public ResponseEntity<Result<GoalWriteOutcomeVO>> cancelGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody MajorActionDTO input,
        HttpServletRequest request) {
        boolean mcp = SecurityConfig.isMcp(request);
        return outcome(lifecycle.goal(GoalChangeSupport.id(goalId), Action.CANCEL, input, key, mcp), mcp);
    }

    @Operation(summary = "预览暂停里程碑")
    @PostMapping("/milestones/{milestoneId}/pause/preview")
    public Result<MilestoneStatusImpactVO> previewMilestonePause(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @Valid @RequestBody VersionedActionDTO input) {
        return Result.success(lifecycle.previewMilestone(GoalChangeSupport.id(milestoneId), Action.PAUSE, input));
    }

    @McpTool("pause_milestone")
    @Operation(summary = "暂停里程碑")
    @PostMapping("/milestones/{milestoneId}/pause")
    public ResponseEntity<Result<MilestoneWriteOutcomeVO>> pauseMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody MajorActionDTO input,
        HttpServletRequest request) {
        boolean mcp = SecurityConfig.isMcp(request);
        return outcome(lifecycle.milestone(GoalChangeSupport.id(milestoneId), Action.PAUSE, input, key, mcp), mcp);
    }

    @Operation(summary = "预览恢复里程碑")
    @PostMapping("/milestones/{milestoneId}/resume/preview")
    public Result<MilestoneStatusImpactVO> previewMilestoneResume(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @Valid @RequestBody VersionedActionDTO input) {
        return Result.success(lifecycle.previewMilestone(GoalChangeSupport.id(milestoneId), Action.RESUME, input));
    }

    @McpTool("resume_milestone")
    @Operation(summary = "恢复里程碑")
    @PostMapping("/milestones/{milestoneId}/resume")
    public ResponseEntity<Result<MilestoneWriteOutcomeVO>> resumeMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody MajorActionDTO input,
        HttpServletRequest request) {
        boolean mcp = SecurityConfig.isMcp(request);
        return outcome(lifecycle.milestone(GoalChangeSupport.id(milestoneId), Action.RESUME, input, key, mcp), mcp);
    }

    @Operation(summary = "预览取消里程碑")
    @PostMapping("/milestones/{milestoneId}/cancel/preview")
    public Result<MilestoneStatusImpactVO> previewMilestoneCancel(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @Valid @RequestBody VersionedActionDTO input) {
        return Result.success(lifecycle.previewMilestone(GoalChangeSupport.id(milestoneId), Action.CANCEL, input));
    }

    @McpTool("cancel_milestone")
    @Operation(summary = "取消里程碑")
    @PostMapping("/milestones/{milestoneId}/cancel")
    public ResponseEntity<Result<MilestoneWriteOutcomeVO>> cancelMilestone(
        @PathVariable @Pattern(regexp = ID_PATTERN) String milestoneId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody MajorActionDTO input,
        HttpServletRequest request) {
        boolean mcp = SecurityConfig.isMcp(request);
        return outcome(lifecycle.milestone(GoalChangeSupport.id(milestoneId), Action.CANCEL, input, key, mcp), mcp);
    }

    @Operation(summary = "归档目标")
    @PostMapping("/goals/{goalId}/archive")
    public Result<GoalHeaderVO> archiveGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input) {
        return Result.success(lifecycle.archive(GoalChangeSupport.id(goalId), true, input, key));
    }

    @Operation(summary = "取消归档目标")
    @PostMapping("/goals/{goalId}/unarchive")
    public Result<GoalHeaderVO> unarchiveGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input) {
        return Result.success(lifecycle.archive(GoalChangeSupport.id(goalId), false, input, key));
    }

    /**
     * 核实目标归档的原始请求。
     *
     * @param goalId 目标标识
     * @param key 原幂等键
     * @param input 原请求
     * @return 匹配回执对应的当前目标，未找到回执时返回空数据
     */
    @Operation(summary = "核实目标归档结果",
        description = "Web-only read-back of the exact request using its original body, goal and idempotency key. This operation never writes.")
    @PostMapping("/goals/{goalId}/archive/result")
    public Result<GoalHeaderVO> getArchiveGoalResult(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(lifecycle.archiveResult(GoalChangeSupport.id(goalId), true, input, key));
    }

    /**
     * 核实目标取消归档的原始请求。
     *
     * @param goalId 目标标识
     * @param key 原幂等键
     * @param input 原请求
     * @return 匹配回执对应的当前目标，未找到回执时返回空数据
     */
    @Operation(summary = "核实目标取消归档结果",
        description = "Web-only read-back of the exact request using its original body, goal and idempotency key. This operation never writes.")
    @PostMapping("/goals/{goalId}/unarchive/result")
    public Result<GoalHeaderVO> getUnarchiveGoalResult(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(lifecycle.archiveResult(GoalChangeSupport.id(goalId), false, input, key));
    }

    private static <T> ResponseEntity<Result<T>> outcome(T result, boolean mcp) {
        return mcp ? ResponseEntity.accepted().body(Result.pending(result)) : ResponseEntity.ok(Result.success(result));
    }
}
