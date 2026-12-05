package com.planloom.task.controller;

import com.planloom.common.result.Result;
import com.planloom.task.model.dto.UpdateTaskNoteDTO;
import com.planloom.task.model.vo.TaskNoteVO;
import com.planloom.task.model.vo.TaskNotesVO;
import com.planloom.task.service.TaskNoteService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.RecordIds.recordId;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class TaskNoteController {
    private final TaskNoteService notes;

    @GetMapping("/tasks/{taskId}/notes")
    public Result<TaskNotesVO> list(
        @PathVariable("taskId") @Pattern(regexp = "[0-9]{1,19}") String taskId,
        @RequestParam(value = "stageName", required = false) @Size(min = 1, max = 200) String stageName) {

        return Result.success(notes.list(recordId(taskId), stageName));
    }

    @PutMapping("/tasks/{taskId}/notes")
    public Result<TaskNoteVO> update(
        @PathVariable("taskId") @Pattern(regexp = "[0-9]{1,19}") String taskId,
        @Valid @RequestBody UpdateTaskNoteDTO change) {

        return Result.success(notes.update(recordId(taskId), change));
    }
}
