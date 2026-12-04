package com.planloom.task.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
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

/**
 * 从 Web 或 MCP 读取及保存任务与具名内部阶段的备注。
 *
 * @author silas
 * @since 2026-12-03
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class TaskNoteController {
    private final TaskNoteService notes;

    /**
     * 读取任务的有效备注。
     *
     * @param taskId 任务标识
     * @param stageName 可选的内部阶段名称
     * @return 符合条件的备注
     * @throws BusinessException 任务不存在或阶段名称无效
     */
    @McpTool("list_task_notes")
    @Operation(summary = "读取任务和内部阶段备注",
        description = "Read current notes for a candidate task or subtask. Supply stageName to read only that exact internal stage.")
    @GetMapping("/tasks/{taskId}/notes")
    public Result<TaskNotesVO> list(
        @PathVariable("taskId") @Pattern(regexp = "[0-9]{1,19}") String taskId,
        @RequestParam(value = "stageName", required = false) @Size(min = 1, max = 200) String stageName) {

        return Result.success(notes.list(recordId(taskId), stageName));
    }

    /**
     * 保存或清空一个备注。
     *
     * @param taskId 任务标识
     * @param change 备注范围、种类和正文
     * @param request 用于判定调用渠道的请求
     * @return 更新后的备注
     * @throws BusinessException 任务不存在、已删除或阶段名称无效
     */
    @McpTool("update_task_note")
    @Operation(summary = "保存任务或内部阶段备注",
        description = "Replace one authorized note by kind and exact stage name. Omit stageName for the task itself. An empty or whitespace-only content clears this note.")
    @PutMapping("/tasks/{taskId}/notes")
    public Result<TaskNoteVO> update(
        @PathVariable("taskId") @Pattern(regexp = "[0-9]{1,19}") String taskId,
        @Valid @RequestBody UpdateTaskNoteDTO change,
        HttpServletRequest request) {

        return Result.success(notes.update(recordId(taskId), change, SecurityConfig.isMcp(request)));
    }
}
