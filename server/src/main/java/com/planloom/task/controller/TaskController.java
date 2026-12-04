package com.planloom.task.controller;

import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.goal.model.dto.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.dto.AttributionCorrectionScopeDTO;
import com.planloom.task.model.dto.CorrectTaskAttributionDTO;
import com.planloom.task.model.dto.CreateRootTaskDTO;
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
import com.planloom.task.model.vo.TaskAttributionCorrectionSegmentsVO;
import com.planloom.task.model.vo.TaskAttributionWriteOutcomeVO;
import com.planloom.task.model.vo.TaskDetailVO;
import com.planloom.task.model.dto.TaskExecutionFactSearchDTO;
import com.planloom.task.model.vo.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskCompletionPreviewVO;
import com.planloom.task.model.vo.TaskCompletionResultVO;
import com.planloom.task.model.vo.TaskCompletionUndoPreviewVO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.task.service.TaskAttributionCorrectionService;
import com.planloom.task.service.TaskDetailService;
import com.planloom.task.service.TaskService;
import com.planloom.task.service.TaskCompletionService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import java.time.LocalDate;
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
import static com.planloom.common.web.ListQueryParameters.scalar;
import static com.planloom.common.web.ListQueryParameters.date;
import static com.planloom.common.web.ListQueryParameters.enumValue;
import static com.planloom.common.web.ListQueryParameters.enumList;
import static com.planloom.common.web.ListQueryParameters.invalid;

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
    /** URL 中允许的资源标识格式。 */
    private static final Pattern ID_PATTERN = Pattern.compile("[0-9]{1,19}");

    /** URL 中状态过滤的参数名。 */
    private static final String STATUS = "status";

    private final TaskService tasks;
    private final TaskDetailService details;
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
        description = "MCP only. Creates a task with attributes and optional dependencies. A root task requires at least one goal attribution. A subtask inherits attributions from its root task. A replay reads back the original task while it remains available. Replaying creation of a deleted task returns 410 RESOURCE_DELETED.")
    @PostMapping("/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<TaskVO> createTask(
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreateTaskDTO request) {

        return Result.success(tasks.create(request, key));
    }

    /**
     * 从 Web 创建根任务。
     *
     * @param key 幂等键
     * @param request 根任务字段
     * @return 已创建任务
     * @throws BusinessException 活动标签不可用或幂等键重复时
     */
    @Operation(summary = "新建根任务",
        description = "Web only. Creates a root task with one or more goal attributions and optional work scope. A replay reads back the original task while it remains available or returns 410 RESOURCE_DELETED after deletion.")
    @PostMapping("/tasks/root")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<TaskVO> createRootTask(
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreateRootTaskDTO request) {

        return Result.success(tasks.createRoot(request, key));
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
            Boolean.TRUE.equals(flag(query, "includeUnmetPredecessors")),
            Boolean.TRUE.equals(flag(query, "includeScope")));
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
        return Result.success(details.detail(taskId(taskId), SecurityConfig.isMcp(request)));
    }

    /**
     * 查询候选任务的真实执行事实及有效备注。
     *
     * @param taskId 任务标识
     * @param query 日期、字面文本及分页条件
     * @return 匹配的执行载体
     * @throws BusinessException 任务不存在或查询无效
     */
    @McpTool(value = "search_task_execution_facts", mcpOnly = true)
    @Operation(summary = "查找候选任务的执行事实",
        description = "Find actual execution records for one task, including records outside its seven recent execution dates. Supply q or a date bound. Filter by a literal substring of the title, effective note, or legacy execution position and issue, or by inclusive carrier business dates. Voided note text cannot match and is never returned. Continue with the same filters and the returned cursor.")
    @GetMapping("/tasks/{taskId}/execution-facts")
    public Result<TaskExecutionFactsPageVO> searchTaskExecutionFacts(
        @PathVariable String taskId,
        @Valid TaskExecutionFactSearchDTO query) {

        return Result.success(tasks.searchExecutionFacts(taskId(taskId), query));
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
     * @return 原操作标识及当前任务
     * @throws BusinessException 字段锁定、结构冲突或图不合法
     */
    @McpTool(value = "update_task", mcpOnly = true)
    @Operation(summary = "修改任务（属性、父子与依赖）",
        description = "MCP only. Writes supplied ordinary fields against the latest task; null clears nullable fields. Changing the parent or replacing dependencies requires baseVersion and validates the final graph. A root task with its own attributions requires clearOwnAttributions: true before assigning a parent. The destination tree must have an attributed root. Attribution periods are updated atomically. A subtask cannot be detached into a root without attributions. After an inconclusive response, MCP reads the task for ordinary field updates and reports the observed values and whether they satisfy the requested edit.")
    @PatchMapping("/tasks/{taskId}")
    public ResponseEntity<Result<TaskVO>> updateTask(
        @PathVariable String taskId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateTaskDTO request) {

        Receipt<TaskVO> receipt = tasks.update(taskId(taskId), request, key);
        return ResponseEntity.ok().header(AuditService.OPERATION_ID_HEADER, Long.toString(receipt.operationId()))
            .body(Result.success(receipt.body()));
    }

    /**
     * 修改 Web 可编辑的任务属性与执行详情。
     *
     * @param taskId 任务标识
     * @param key 幂等键
     * @param request 待合并的属性
     * @return 原操作标识及当前任务
     * @throws BusinessException 字段锁定或写入请求不合法
     */
    @Operation(summary = "修改任务属性与执行详情",
        description = "Web only. Writes supplied fields against the latest task; null clears nullable fields. Criteria, details and needsReview are locked when completed; criteria and details when cancelled. After an inconclusive response, Web reads the task and retains outstanding changes. A further save is an independent operation authorized by the user after reading the current task.")
    @PatchMapping("/tasks/{taskId}/details")
    public ResponseEntity<Result<TaskVO>> updateTaskDetails(
        @PathVariable String taskId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateTaskDetailsDTO request) {

        Receipt<TaskVO> receipt = tasks.updateDetails(taskId(taskId), request, key);
        return ResponseEntity.ok().header(AuditService.OPERATION_ID_HEADER, Long.toString(receipt.operationId()))
            .body(Result.success(receipt.body()));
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
        description = "MCP only. Read the task detail for the current paths and baseVersion before replacing the full set of root task attributions. Retain at least one goal. Updates effective goal periods for additions and removals and preserves historical investment.")
    @PutMapping("/tasks/{taskId}/attributions")
    public Result<TaskVO> updateTaskAttributions(@PathVariable String taskId,
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
     * @param taskId 任务标识
     * @param dateFrom 首个业务日期
     * @param dateTo 最后一个业务日期
     * @return 更正范围内时段的现有物化目标
     */
    @Operation(summary = "读取更正范围内时段的当前统计归属",
        description = "Web only. Reads the current materialized goal membership of this task's execution segments in the inclusive correction range. Running and voided segments are included with their state but are not counted as investment. History must be read separately.")
    @GetMapping("/tasks/{taskId}/attribution-corrections")
    public Result<TaskAttributionCorrectionSegmentsVO> listTaskAttributionCorrectionSegments(
        @PathVariable String taskId,
        @RequestParam LocalDate dateFrom,
        @RequestParam LocalDate dateTo) {

        return Result.success(attributionCorrections.current(taskId(taskId), dateFrom, dateTo));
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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
        @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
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

}
