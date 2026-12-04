package com.planloom.task.controller;

import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.task.model.vo.TaskDeletionPreviewVO;
import com.planloom.task.service.TaskDeletionService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.recordId;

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

    /**
     * @param id 任务标识
     * @return 永久删除预览
     */
    @Operation(summary = "预览永久删除任务", description = "Web-only preview: blockers, scope and free-text residue.")
    @PostMapping("/tasks/{id}/deletion-preview")
    public Result<TaskDeletionPreviewVO> previewTaskDeletion(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id) {

        return Result.success(service.preview(recordId(id)));
    }

    /**
     * @param id 任务标识
     * @param baseVersion 已确认版本
     * @param previewBasis 已确认的预览依据
     * @param key 幂等键
     * @return 删除结果
     */
    @Operation(summary = "永久删除任务及其关联数据",
        description = "Web only. Deletes attributions, attribution periods, decision links and terminal pending "
            + "changes and notes belonging to the task. A replay returns the original 200.")
    @DeleteMapping("/tasks/{id}")
    public Result<Void> deleteTask(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id,
        @RequestParam("baseVersion") @Min(0) long baseVersion,
        @RequestParam("previewBasis") @Pattern(regexp = "pv1:[a-f0-9]{64}") String previewBasis,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key) {

        service.delete(recordId(id), new PreviewedActionDTO(baseVersion, previewBasis), key);
        return Result.success(null);
    }

}
