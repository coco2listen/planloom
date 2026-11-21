package com.planloom.task.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.goal.model.dto.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.dto.CreateIndependentTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.enums.StartedFilter;
import com.planloom.task.model.enums.TaskSort;
import com.planloom.task.model.enums.TaskStatus;
import com.planloom.task.model.enums.TaskStatusFilter;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.task.service.TaskService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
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
        description = "MCP only. Creates a task with attributes, parent, dependencies and attributions; graphs checked with recursive CTEs.")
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
            flag(query, "schedulable"), enumValue(query, "sort", TaskSort.class, TaskSort.DUE_DATE));
        return Result.success(tasks.list(filters));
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
