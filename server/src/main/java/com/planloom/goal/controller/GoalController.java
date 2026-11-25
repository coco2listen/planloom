package com.planloom.goal.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.goal.model.dto.CreateGoalDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.dto.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.dto.GoalListQueryDTO.Sort;
import com.planloom.goal.model.dto.GoalListQueryDTO.StatusFilter;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.vo.GoalCreatedVO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.model.vo.GoalListVO;
import com.planloom.goal.service.GoalService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 目标的双渠道读取和 MCP 创建。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class GoalController {
    /** 名称搜索文本的最大长度。 */
    private static final int MAX_QUERY_LENGTH = 200;
    /** 归档开关开启的查询值。 */
    private static final String INCLUDE_ARCHIVED = "true";
    /** 归档开关关闭的查询值。 */
    private static final String EXCLUDE_ARCHIVED = "false";
    /** 业务日期的固定格式。 */
    private static final java.util.regex.Pattern DATE_PATTERN =
        java.util.regex.Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");

    private final GoalService goals;

    /**
     * 经 MCP 创建目标和初始路线。
     *
     * @param key 幂等键
     * @param input 目标、阶段及里程碑
     * @return 目标详情和正式标识映射
     * @throws BusinessException 幂等、引用或阶段图约束失败时
     */
    @McpTool(value = "create_goal", mcpOnly = true)
    @Operation(summary = "创建目标及其规划结构",
        description = "MCP only. Creates the goal with optional phases, milestones and tasks in one transaction using request-scoped clientRef (ticket 49 Q15). Existing tasks may only be referenced as parents or dependency targets. A replay returns the same id mappings while the goal remains available, or 410 RESOURCE_DELETED if the original goal was deleted.")
    @PostMapping("/goals")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<GoalCreatedVO> createGoal(
        @RequestHeader("Idempotency-Key") @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreateGoalDTO input) {

        return Result.success(goals.create(input, key));
    }

    /**
     * 读取当前调用渠道可用的目标详情。
     *
     * @param goalId 目标标识
     * @param request 当前 HTTP 请求，用于识别调用渠道
     * @return 目标详情与进度
     * @throws BusinessException 标识无效或目标不存在时
     */
    @McpTool("get_goal_detail")
    @Operation(summary = "读取目标详情页聚合数据",
        description = "Goal detail page aggregate. Full change history is read separately through the audit module. allowedActions follows the calling channel.")
    @GetMapping("/goals/{goalId}")
    public Result<GoalDetailVO> getGoalDetail(
        @PathVariable @Pattern(regexp = "[0-9]{1,19}") String goalId,
        HttpServletRequest request) {

        try {
            return Result.success(goals.detail(Long.parseLong(goalId), SecurityConfig.isMcp(request)));
        } catch (NumberFormatException error) {
            throw invalid("goalId");
        }
    }

    /**
     * 筛选并排序目标列表。
     *
     * @param query HTTP 查询参数
     * @return 组合筛选后的目标列表
     * @throws BusinessException 筛选或排序参数无效时
     */
    @McpTool("list_goals")
    @Operation(summary = "读取目标列表",
        description = "Goal list with filters (OR within a dimension, AND across). Sorted, then by goal id for stability; items missing the sort field go last. Not paged.")
    @GetMapping("/goals")
    public Result<GoalListVO> listGoals(
        @RequestParam MultiValueMap<String, String> query) {

        String q = scalar(query, "q");
        if (q != null && q.length() > MAX_QUERY_LENGTH) {
            throw invalid("q");
        }
        List<StatusFilter> statuses = enumList(query, "status", StatusFilter.class);
        if (statuses.contains(StatusFilter.ALL) && statuses.size() != 1) {
            throw invalid("status");
        }
        Deadline deadline = enumValue(query, "deadline", Deadline.class, null);
        LocalDate from = date(query, "deadlineFrom");
        LocalDate to = date(query, "deadlineTo");
        boolean range = deadline == Deadline.RANGE;
        boolean validRange = from != null && to != null && !from.isAfter(to);
        if (range && !validRange) {
            throw invalid("deadline");
        }
        boolean hasDate = from != null || to != null;
        if (!range && hasDate) {
            throw invalid("deadline");
        }
        GoalListQueryDTO filters =
            new GoalListQueryDTO(q, GoalListQueryDTO.statuses(query.containsKey("status") ? statuses : null),
                Set.copyOf(enumList(query, "priority", Priority.class)), deadline, from, to,
                flag(query, "includeArchived"), flag(query, "includeDependencyBlockers"),
                enumValue(query, "sort", Sort.class, Sort.PRIORITY));
        return Result.success(goals.list(filters));
    }

    private static boolean flag(MultiValueMap<String, String> query, String key) {
        String value = scalar(query, key);
        if (value != null && !INCLUDE_ARCHIVED.equals(value) && !EXCLUDE_ARCHIVED.equals(value)) {
            throw invalid(key);
        }
        return INCLUDE_ARCHIVED.equals(value);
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
        return new BusinessException(HttpStatus.BAD_REQUEST,
            com.planloom.common.exception.ProblemCode.VALIDATION_FAILED,
            "请求参数不合法", problem -> problem.setFieldErrors(List.of(new FieldError(field, "参数无效"))));
    }
}
