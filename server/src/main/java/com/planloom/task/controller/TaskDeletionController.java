package com.planloom.task.controller;

import com.planloom.common.result.Result;
import com.planloom.task.model.vo.TaskDeletionPreviewVO;
import com.planloom.task.service.TaskDeletionService;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.recordId;

@RestController
@RequestMapping("/api/tasks/{id}")
@RequiredArgsConstructor
public class TaskDeletionController {
    private final TaskDeletionService service;

    @PostMapping("/deletion-preview")
    public Result<TaskDeletionPreviewVO> previewTaskDeletion(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id) {

        return Result.success(service.preview(recordId(id)));
    }

    @DeleteMapping
    public Result<Void> deleteTask(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id) {

        service.delete(recordId(id));
        return Result.success(null);
    }

}
