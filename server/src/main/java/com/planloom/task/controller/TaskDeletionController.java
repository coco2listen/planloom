package com.planloom.task.controller;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.task.model.vo.TaskDeletionPreviewVO;
import com.planloom.task.service.TaskDeletionService;
import com.planloom.snapshot.service.SnapshotService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 任务的 Web 永久删除入口。
 *
 * @author silas
 * @since 2026-11-21
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class TaskDeletionController {
    private final TaskDeletionService service;
    private final SnapshotService snapshots;

    /**
     * @param id 任务标识
     * @return 永久删除预览
     */
    @Operation(summary = "预览永久删除任务", description = "Web-only preview: blockers, scope and free-text residue.")
    @PostMapping("/tasks/{id}/deletion-preview")
    public Result<TaskDeletionPreviewVO> previewTaskDeletion(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id) {

        return Result.success(service.preview(parseId(id)));
    }

    /**
     * @param id 任务标识
     * @param baseVersion 已确认版本
     * @param previewBasis 已确认的预览依据
     * @param key 幂等键
     * @return 删除结果
     */
    @Operation(summary = "永久删除任务及其关联数据",
        description = "Web only. Deletes attributions, attribution periods, decision links and terminal pending changes targeting the task. A replay returns the original 200. Marks the HTML snapshot stale (PERMANENT_DELETION) in the same transaction; after commit and before responding, the snapshot is refreshed outside the transaction (old file removed when generation fails). The snapshot outcome never changes this 200; the Web reads getSnapshotStatus afterwards to show residue (ticket 52 Q6).")
    @DeleteMapping("/tasks/{id}")
    public ResponseEntity<Result<Void>> deleteTask(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id,
        @RequestParam("baseVersion") @Min(0) long baseVersion,
        @RequestParam("previewBasis") @Pattern(regexp = "pv1:[a-f0-9]{64}") String previewBasis,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key) {

        Replay<Void> outcome = service.delete(parseId(id),
            new PreviewedActionDTO(baseVersion, previewBasis), key);
        if (outcome.applied()) {
            snapshots.refreshAfterCommit();
        }
        return ResponseEntity.status(outcome.status()).body(Result.success(null));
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
