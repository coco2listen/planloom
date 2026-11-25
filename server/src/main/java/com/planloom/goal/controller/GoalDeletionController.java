package com.planloom.goal.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.goal.model.vo.GoalDeletionPreviewVO;
import com.planloom.goal.service.GoalDeletionService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 目标的 Web 删除入口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalDeletionController {
    private final GoalDeletionService service;

    /**
     * @param id 目标标识
     * @return 删除预览
     */
    @Operation(summary = "预览删除目标及其专属任务",
        description = "Web-only preview of the goal and exclusive task trees leaving current work, "
            + "shared task trees and their remaining goals, route and rule effects, blockers and retained free text. "
            + "Existing plan versions, execution records and historical goal attribution are retained.")
    @PostMapping("/goals/{id}/deletion-preview")
    public Result<GoalDeletionPreviewVO> previewGoalDeletion(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id) {

        return Result.success(service.preview(parseId(id)));
    }

    /**
     * @param id 目标标识
     * @param baseVersion 已确认版本
     * @param previewBasis 已确认的预览依据
     * @param key 幂等键
     * @return 删除结果
     */
    @Operation(summary = "删除目标及其专属任务",
        description = "Web only. Soft-deletes the goal and its exclusive task trees, removes its current task "
            + "attributions and rule scopes, and hides its route from current work. Shared task trees retain their "
            + "remaining goals. Formal plan versions, execution records and historical goal attribution are retained. "
            + "Rules losing all goals are disabled. Rechecks the preview basis and blockers in the "
            + "same write transaction. A changed basis returns PREVIEW_OUTDATED; a matching blocked preview returns "
            + "DELETION_BLOCKED. A replay returns the original 200.")
    @DeleteMapping("/goals/{id}")
    public Result<Void> deleteGoal(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id,
        @RequestParam("baseVersion") @Min(0) long baseVersion,
        @RequestParam("previewBasis") @Pattern(regexp = "pv1:[a-f0-9]{64}") String previewBasis,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key) {

        service.delete(parseId(id), new PreviewedActionDTO(baseVersion, previewBasis), key);
        return Result.success(null);
    }

    private static long parseId(String id) {
        try {
            return Long.parseLong(id);
        } catch (NumberFormatException invalid) {
            String message = "记录标识超出允许范围";
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, message,
                problem -> problem.setFieldErrors(List.of(new FieldError("id", message))));
        }
    }
}
