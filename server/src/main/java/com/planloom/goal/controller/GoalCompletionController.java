package com.planloom.goal.controller;

import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.goal.model.vo.GoalCompletionPreviewVO;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalCompletionService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Web 目标完成、预览和撤销的 HTTP 入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalCompletionController {
    /** 目标标识的请求格式。 */
    private static final String ID_PATTERN = "[0-9]{1,19}";

    private final GoalCompletionService completion;

    /**
     * @param goalId 目标标识
     * @param input 目标版本
     * @return 完成预览
     */
    @Operation(summary = "预览确认目标完成",
        description = "Web-only preview: open milestones, active phases and all todo tasks.")
    @PostMapping("/goals/{goalId}/complete/preview")
    public Result<GoalCompletionPreviewVO> previewGoalCompletion(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(completion.preview(GoalChangeSupport.id(goalId), input));
    }

    /**
     * @param goalId 目标标识
     * @param key 幂等键
     * @param input 目标版本和预览依据
     * @return 已完成目标
     */
    @Operation(summary = "确认目标完成",
        description = "Web only, from ACTIVE or PAUSED; never changes other objects (05 Q19).")
    @PostMapping("/goals/{goalId}/complete")
    public Result<GoalHeaderVO> completeGoal(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody PreviewedActionDTO input) {

        return Result.success(completion.complete(GoalChangeSupport.id(goalId), input, key));
    }

    /**
     * @param goalId 目标标识
     * @param key 幂等键
     * @param input 目标版本
     * @return 恢复进行中的目标
     */
    @Operation(summary = "撤销目标完成",
        description = "Web only. Back to ACTIVE (ticket 49 Q12); the completion record is kept.")
    @PostMapping("/goals/{goalId}/undo-completion")
    public Result<GoalHeaderVO> undoGoalCompletion(
        @PathVariable @Pattern(regexp = ID_PATTERN) String goalId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(completion.undo(GoalChangeSupport.id(goalId), input, key));
    }
}
