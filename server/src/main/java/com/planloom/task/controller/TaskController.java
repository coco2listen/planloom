package com.planloom.task.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.goal.model.dto.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.dto.AttributionCorrectionScopeDTO;
import com.planloom.task.model.dto.CorrectTaskAttributionDTO;
import com.planloom.task.model.dto.CreateIndependentTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.dto.UpdateTaskAttributionsDTO;
import com.planloom.task.model.dto.UpdateTaskDTO;
import com.planloom.task.model.dto.UpdateTaskDetailsDTO;
import com.planloom.task.model.enums.TaskAction;
import com.planloom.task.model.enums.StartedFilter;
import com.planloom.task.model.enums.TaskSort;
import com.planloom.task.model.enums.TaskStatus;
import com.planloom.task.model.enums.TaskStatusFilter;
import com.planloom.task.model.vo.AttributionCorrectionPreviewVO;
import com.planloom.task.model.vo.TaskAttributionWriteOutcomeVO;
import com.planloom.task.model.vo.TaskDetailVO;
import com.planloom.task.model.vo.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskCompletionPreviewVO;
import com.planloom.task.model.vo.TaskCompletionResultVO;
import com.planloom.task.model.vo.TaskCompletionUndoPreviewVO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.task.service.TaskAttributionCorrectionService;
import com.planloom.task.service.TaskService;
import com.planloom.task.service.TaskCompletionService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 任务创建和组合筛选的渠道入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class TaskController {
    /** 名称过滤的最大长度。 */
    private static final int MAX_QUERY_LENGTH = 200;
    /** URL 中允许的自然日期格式。 */
    private static final Pattern DATE_PATTERN = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
    /** URL 中允许的资源标识格式。 */
    private static final Pattern ID_PATTERN = Pattern.compile("[0-9]{1,19}");

    /** URL 中状态过滤的参数名。 */
    private static final String STATUS = "status";

    private final TaskService tasks;
    private final TaskAttributionCorrectionService attributionCorrections;
    private final TaskCompletionService completion;

    /**
     * 通过 MCP 创建具备父子、依赖或归属关系的任务。
     *
     * @param key 幂等键
     * @param request 任务属性与关系
     * @return 已创建任务
     * @throws BusinessException 引用或图的校验失败时
     */
    @McpTool(value = "create_task", mcpOnly = true)
    @Operation(summary = "创建任务",
        description = "MCP only. Creates a task with attributes, parent, dependencies and attributions; graphs checked with recursive CTEs. A replay reads back the original task while it remains available. Replaying creation of a deleted task returns 410 RESOURCE_DELETED.")
    @PostMapping("/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<TaskVO> createTask(
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreateTaskDTO request) {

        return Result.success(tasks.create(request, key));
    }

    /**
     * 从 Web 创建独立任务。
     *
     * @param key 幂等键
     * @param request 独立任务字段
     * @return 已创建任务
     * @throws BusinessException 活动标签不可用或幂等键重复时
     */
    @Operation(summary = "新建独立任务",
        description = "Web only (05 Q7; ticket 15 Q30 split). A retry with the same Idempotency-Key never creates twice.")
    @PostMapping("/tasks/independent")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<TaskVO> createIndependentTask(
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreateIndependentTaskDTO request) {

        return Result.success(tasks.createIndependent(request, key));
    }

    /**
     * 读取去重后的任务列表。
     *
     * @param query HTTP 查询参数
     * @return 任务列表
     * @throws BusinessException 筛选参数格式或组合不合法时
     */
    @McpTool("list_tasks")
    @Operation(summary = "读取任务列表",
        description = "Flat task list; a shared task is listed and counted once. OR within a dimension, AND across; sorted, then by task id; items missing the sort field go last. Not paged.")
    @GetMapping("/tasks")
    public Result<TaskListVO> listTasks(
        @RequestParam MultiValueMap<String, String> query) {

        String q = scalar(query, "q");
        if (q != null && q.length() > MAX_QUERY_LENGTH) {
            throw invalid("q");
        }
        Deadline deadline = enumValue(query, "deadline", Deadline.class, null);
        LocalDate from = date(query, "deadlineFrom");
        LocalDate to = date(query, "deadlineTo");
        boolean range = deadline == Deadline.RANGE;
        boolean validRange = from != null && to != null && !from.isAfter(to);
        boolean hasBounds = from != null || to != null;
        boolean validDeadline = range ? validRange : !hasBounds;
        if (!validDeadline) {
            throw invalid("deadline");
        }
        TaskListQueryDTO filters = new TaskListQueryDTO(q, ids(query, "goalIds"),
            Boolean.TRUE.equals(flag(query, "includeIndependent")), ids(query, "activityTagIds"),
            Set.copyOf(enumList(query, "priority", Priority.class)), deadline, from, to, statuses(query),
            enumValue(query, "started", StartedFilter.class, null), Boolean.TRUE.equals(flag(query, "includeArchived")),
            flag(query, "schedulable"), enumValue(query, "sort", TaskSort.class, TaskSort.DUE_DATE),
            Boolean.TRUE.equals(flag(query, "includeUnmetPredecessors")));
        return Result.success(tasks.list(filters));
    }

    /**
     * 聚合读取任务详情。
     *
     * @param taskId 任务标识
     * @param request 当前 HTTP 请求
     * @return 任务及其关系和操作状态
     * @throws BusinessException 任务不存在
     */
    @McpTool("get_task_detail")
    @Operation(summary = "读取任务详情页聚合数据")
    @GetMapping("/tasks/{taskId}")
    public Result<TaskDetailVO> getTaskDetail(@PathVariable String taskId, HttpServletRequest request) {
        return Result.success(tasks.detail(taskId(taskId), SecurityConfig.isMcp(request)));
    }

    /**
     * Web 分页读取任务的有效执行历史，业务日内保持完整。
     *
     * @param taskId 任务标识
     * @param before 上一页返回的游标
     * @param limit 每页业务日期数量
     * @return 该页历史、记录天数及后续游标
     * @throws BusinessException 游标无效或任务不存在
     */
    @Operation(summary = "分页读取任务执行历史",
        description = "Web only. Pages by business date in descending order with an opaque cursor; a date is never split, and pages never repeat or skip dates (ticket 49 Q20).")
    @GetMapping("/tasks/{taskId}/execution-history")
    public Result<TaskExecutionHistoryPageVO> listTaskExecutionHistory(
        @PathVariable String taskId,
        @RequestParam(required = false) String before,
        @RequestParam(defaultValue = "14") @Min(1) @Max(30) int limit) {

        return Result.success(tasks.executionHistory(taskId(taskId), before, limit));
    }

    /**
     * 修改任务属性与结构。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param request 待合并的属性和结构
     * @return 写入后的任务
     * @throws BusinessException 字段冲突或图不合法
     */
    @McpTool(value = "update_task", mcpOnly = true)
    @Operation(summary = "修改任务（属性、父子与依赖）")
    @PatchMapping("/tasks/{taskId}")
    public Result<TaskVO> updateTask(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateTaskDTO request) {
        return Result.success(tasks.update(taskId(taskId), request, key));
    }

    /**
     * 修改 Web 可编辑的任务属性与执行详情。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param request 待合并的属性
     * @return 写入后的任务
     * @throws BusinessException 字段冲突或已锁定
     */
    @Operation(summary = "修改任务属性与执行详情")
    @PatchMapping("/tasks/{taskId}/details")
    public Result<TaskVO> updateTaskDetails(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateTaskDetailsDTO request) {
        return Result.success(tasks.updateDetails(taskId(taskId), request, key));
    }

    /**
     * 替换根任务的当前归属。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param request 完整归属与版本依据
     * @return 写入后的任务
     * @throws BusinessException 版本冲突、任务状态或归属不合法
     */
    @McpTool(value = "update_task_attributions", mcpOnly = true)
    @Operation(summary = "修改任务当前归属",
        description = "MCP only. Root tasks only; closes and opens attribution periods; historical investment is unchanged (05 Q9).")
    @PutMapping("/tasks/{taskId}/attributions")
    public Result<TaskVO> updateTaskAttributions(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateTaskAttributionsDTO request) {

        return Result.success(tasks.updateAttributions(taskId(taskId), request, key));
    }

    /**
     * 暂停任务。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param input 版本依据
     * @param request 当前 HTTP 请求
     * @return 写入后的任务
     * @throws BusinessException 状态转换或版本不合法
     */
    @McpTool("pause_task")
    @Operation(summary = "暂停任务")
    @PostMapping("/tasks/{taskId}/pause")
    public Result<TaskVO> pauseTask(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input, HttpServletRequest request) {
        return Result.success(tasks.transition(taskId(taskId), TaskAction.PAUSE, input, key,
            SecurityConfig.isMcp(request)));
    }

    /**
     * 恢复暂停的任务。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param input 版本依据
     * @param request 当前 HTTP 请求
     * @return 写入后的任务
     * @throws BusinessException 状态转换或版本不合法
     */
    @McpTool("resume_task")
    @Operation(summary = "恢复任务")
    @PostMapping("/tasks/{taskId}/resume")
    public Result<TaskVO> resumeTask(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input, HttpServletRequest request) {
        return Result.success(tasks.transition(taskId(taskId), TaskAction.RESUME, input, key,
            SecurityConfig.isMcp(request)));
    }

    /**
     * 取消任务。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param input 版本依据
     * @param request 当前 HTTP 请求
     * @return 写入后的任务
     * @throws BusinessException 状态转换或版本不合法
     */
    @McpTool("cancel_task")
    @Operation(summary = "取消任务")
    @PostMapping("/tasks/{taskId}/cancel")
    public Result<TaskVO> cancelTask(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input, HttpServletRequest request) {
        return Result.success(tasks.transition(taskId(taskId), TaskAction.CANCEL, input, key,
            SecurityConfig.isMcp(request)));
    }

    /**
     * 将已取消任务恢复为待办。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param input 版本依据
     * @param request 当前 HTTP 请求
     * @return 写入后的任务
     * @throws BusinessException 状态转换或版本不合法
     */
    @McpTool("restore_task")
    @Operation(summary = "从已取消恢复任务")
    @PostMapping("/tasks/{taskId}/restore")
    public Result<TaskVO> restoreTask(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO input, HttpServletRequest request) {
        return Result.success(tasks.transition(taskId(taskId), TaskAction.RESTORE, input, key,
            SecurityConfig.isMcp(request)));
    }

    /**
     * 预览指定范围内的归属更正。
     *
     * @param taskId 任务标识
     * @param input 业务日期和目标
     * @return 预览依据和预计投入变化
     */
    @Operation(summary = "预览更正历史归属", description = "Web-only preview.")
    @PostMapping("/tasks/{taskId}/attribution-corrections/preview")
    public Result<AttributionCorrectionPreviewVO> previewTaskAttributionCorrection(
        @PathVariable String taskId,
        @Valid @RequestBody AttributionCorrectionScopeDTO input) {

        return Result.success(attributionCorrections.preview(taskId(taskId), input));
    }

    /**
     * 确认历史归属更正或提交待确认变更。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param input 更正范围与渠道字段
     * @param request 当前 HTTP 请求
     * @return 渠道对应的更正或提议结果
     */
    @McpTool("correct_task_attribution_history")
    @Operation(summary = "更正历史归属",
        description = "Major operation (05 Q16). Web executes after preview (200); MCP creates a pending change (202). Writes attribution_correction and re-materializes execution_segment_goal in the range; segments, actual time and frozen plan versions are unchanged.")
    @PostMapping("/tasks/{taskId}/attribution-corrections")
    public ResponseEntity<Result<TaskAttributionWriteOutcomeVO>> correctTaskAttributionHistory(
        @PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CorrectTaskAttributionDTO input,
        HttpServletRequest request) {

        boolean mcp = SecurityConfig.isMcp(request);
        TaskAttributionWriteOutcomeVO result = attributionCorrections.correct(taskId(taskId), input, key, mcp);
        return mcp ? ResponseEntity.status(HttpStatus.ACCEPTED).body(Result.pending(result))
            : ResponseEntity.ok(Result.success(result));
    }

    /**
     * @param taskId 任务标识
     * @param request 当前版本
     * @return 任务完成预览
     */
    @Operation(summary = "预览确认任务完成")
    @PostMapping("/tasks/{taskId}/complete/preview")
    public Result<TaskCompletionPreviewVO> previewTaskCompletion(@PathVariable String taskId,
        @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(completion.preview(taskId(taskId), request));
    }

    /**
     * @param taskId 任务标识
     * @param key 幂等键
     * @param request 版本和预览依据
     * @return 任务完成确认结果
     */
    @Operation(summary = "确认任务完成")
    @PostMapping("/tasks/{taskId}/complete")
    public Result<TaskCompletionResultVO> completeTask(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody PreviewedActionDTO request) {
        return Result.success(completion.complete(taskId(taskId), request, key));
    }

    /**
     * @param taskId 任务标识
     * @param request 当前版本
     * @return 撤销完成的预览
     */
    @Operation(summary = "预览撤销任务完成")
    @PostMapping("/tasks/{taskId}/undo-completion/preview")
    public Result<TaskCompletionUndoPreviewVO> previewTaskCompletionUndo(@PathVariable String taskId,
        @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(completion.previewUndo(taskId(taskId), request));
    }

    /**
     * @param taskId 任务标识
     * @param key 幂等键
     * @param request 版本和预览依据
     * @return 恢复待办的任务
     */
    @Operation(summary = "撤销任务完成")
    @PostMapping("/tasks/{taskId}/undo-completion")
    public Result<TaskVO> undoTaskCompletion(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody PreviewedActionDTO request) {
        return Result.success(completion.undo(taskId(taskId), request, key));
    }

    /**
     * @param taskId 任务标识
     * @param key 幂等键
     * @param request 当前版本
     * @return 归档后的任务
     */
    @Operation(summary = "归档任务")
    @PostMapping("/tasks/{taskId}/archive")
    public Result<TaskVO> archiveTask(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(completion.setArchived(taskId(taskId), request, key, true));
    }

    /**
     * @param taskId 任务标识
     * @param key 幂等键
     * @param request 当前版本
     * @return 取消归档后的任务
     */
    @Operation(summary = "取消归档任务")
    @PostMapping("/tasks/{taskId}/unarchive")
    public Result<TaskVO> unarchiveTask(@PathVariable String taskId,
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(completion.setArchived(taskId(taskId), request, key, false));
    }

    private static long taskId(String value) {
        try {
            if (ID_PATTERN.matcher(value).matches()) {
                return Long.parseLong(value);
            }
        } catch (NumberFormatException error) {
            throw invalid("taskId");
        }
        throw invalid("taskId");
    }

    private static Set<TaskStatus> statuses(MultiValueMap<String, String> query) {
        List<TaskStatusFilter> filters = enumList(query, STATUS, TaskStatusFilter.class);
        if (filters.isEmpty()) {
            return Set.of(TaskStatus.TODO, TaskStatus.PAUSED);
        }
        if (filters.contains(TaskStatusFilter.ALL)) {
            if (filters.size() > 1) {
                throw invalid(STATUS);
            }
            return EnumSet.allOf(TaskStatus.class);
        }
        return filters.stream().map(filter -> TaskStatus.valueOf(filter.name())).collect(Collectors.toSet());
    }

    private static Boolean flag(MultiValueMap<String, String> query, String name) {
        String value = scalar(query, name);
        if (value == null) {
            return null;
        }
        return switch (value) {
            case "true" -> true;
            case "false" -> false;
            default -> throw invalid(name);
        };
    }

    private static Set<Long> ids(MultiValueMap<String, String> query, String name) {
        List<String> values = query.get(name);
        if (values == null) {
            return Set.of();
        }
        try {
            Set<Long> ids = values.stream().map(value -> {
                if (!ID_PATTERN.matcher(value).matches()) {
                    throw invalid(name);
                }
                return Long.parseLong(value);
            }).collect(Collectors.toSet());
            if (ids.isEmpty() || ids.size() != values.size()) {
                throw invalid(name);
            }
            return ids;
        } catch (NumberFormatException error) {
            throw invalid(name);
        }
    }

    private static String scalar(MultiValueMap<String, String> query, String key) {
        List<String> values = query.get(key);
        if (values == null) {
            return null;
        }
        if (values.size() != 1 || values.getFirst().isEmpty()) {
            throw invalid(key);
        }
        return values.getFirst();
    }

    private static LocalDate date(MultiValueMap<String, String> query, String key) {
        String value = scalar(query, key);
        if (value == null) {
            return null;
        }
        try {
            if (!DATE_PATTERN.matcher(value).matches()) {
                throw invalid(key);
            }
            return LocalDate.parse(value);
        } catch (DateTimeParseException error) {
            throw invalid(key);
        }
    }

    private static <E extends Enum<E>> E enumValue(MultiValueMap<String, String> query, String key, Class<E> type,
        E fallback) {
        String value = scalar(query, key);
        return value == null ? fallback : fromEnum(key, type, value);
    }

    private static <E extends Enum<E>> List<E> enumList(MultiValueMap<String, String> query, String key,
        Class<E> type) {
        List<String> values = query.get(key);
        if (values == null) {
            return List.of();
        }
        if (values.isEmpty() || Set.copyOf(values).size() != values.size()) {
            throw invalid(key);
        }
        return values.stream().map(value -> fromEnum(key, type, value)).toList();
    }

    private static <E extends Enum<E>> E fromEnum(String key, Class<E> type, String value) {
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException error) {
            throw invalid(key);
        }
    }

    private static BusinessException invalid(String field) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请求参数不合法",
            problem -> problem.setFieldErrors(List.of(new FieldError(field, "参数无效"))));
    }
}
