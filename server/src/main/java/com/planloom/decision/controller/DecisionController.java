package com.planloom.decision.controller;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.decision.model.dto.CreateDecisionDTO;
import com.planloom.decision.model.dto.UpdateDecisionDTO;
import com.planloom.decision.model.enums.DecisionStatus;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.model.vo.DecisionListVO;
import com.planloom.decision.model.vo.DecisionVO;
import com.planloom.decision.service.DecisionService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供 MCP 独占的决策写入和双渠道读取。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class DecisionController {
    /** Snowflake 标识的契约格式。 */
    private static final Pattern ID = Pattern.compile("^[0-9]{1,19}$");
    /** 筛选决策时提供的关联类型。 */
    private static final String TARGET_TYPE = "targetType";
    /** 筛选决策时提供的关联标识。 */
    private static final String TARGET_ID = "targetId";
    /** 决策状态筛选参数。 */
    private static final String STATUS = "status";

    private final DecisionService decisions;

    /**
     * 读取按状态分组的决策。
     *
     * @param query 可选状态及成对的关联对象参数
     * @return 决策列表与计数
     */
    @McpTool("list_decisions")
    @Operation(summary = "读取决策",
        description = "Grouped by status (pending, confirmed, skipped), newest update first within a group.")
    @GetMapping("/decisions")
    public Result<DecisionListVO> listDecisions(
        @RequestParam MultiValueMap<String, String> query) {

        String rawType = scalar(query, TARGET_TYPE);
        String rawId = scalar(query, TARGET_ID);
        if ((rawType == null) != (rawId == null)) {
            throw invalid(rawType == null ? TARGET_TYPE : TARGET_ID, "关联对象的类型和标识须同时提供");
        }
        LinkTargetType type = rawType == null ? null : choice(LinkTargetType.class, rawType, TARGET_TYPE);
        Long id = rawId == null ? null : id(rawId, TARGET_ID);
        List<DecisionStatus> statuses = query.getOrDefault(STATUS, List.of()).stream()
            .map(value -> choice(DecisionStatus.class, value, STATUS)).toList();
        if (statuses.stream().distinct().count() != statuses.size()) {
            throw invalid(STATUS, "状态不能重复");
        }
        return Result.success(decisions.list(statuses, type, id));
    }

    /**
     * 创建决策并返回写入状态。
     *
     * @param key 幂等键
     * @param input 决策内容
     * @return 已保存的当前决策
     */
    @McpTool(value = "create_decision", mcpOnly = true)
    @Operation(summary = "创建决策",
        description = "MCP only. CONFIRMED needs a conclusion; dependencies are checked with recursive CTEs.")
    @PostMapping("/decisions")
    public ResponseEntity<Result<DecisionVO>> createDecision(
        @Nullable @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreateDecisionDTO input) {

        return response(decisions.create(input, key));
    }

    /**
     * 修改指定决策的已提交字段。
     *
     * @param decisionId 决策标识
     * @param key 幂等键
     * @param input 需要变更的字段及基准版本
     * @return 已保存的当前决策
     */
    @McpTool(value = "update_decision", mcpOnly = true)
    @Operation(summary = "修改决策",
        description = "MCP only. Status may move freely among the three values; it never confirms a major operation (05 Q11.5).")
    @PatchMapping("/decisions/{decisionId}")
    public ResponseEntity<Result<DecisionVO>> updateDecision(
        @PathVariable String decisionId,
        @Nullable @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateDecisionDTO input) {

        return response(decisions.update(id(decisionId, "decisionId"), input, key));
    }

    private static ResponseEntity<Result<DecisionVO>> response(Replay<DecisionVO> replay) {
        return ResponseEntity.status(replay.status()).body(Result.success(replay.body()));
    }

    private static String scalar(MultiValueMap<String, String> query, String field) {
        List<String> values = query.get(field);
        if (values != null && values.size() != 1) {
            throw invalid(field, "参数只能提供一次");
        }
        return values == null ? null : values.getFirst();
    }

    private static <T extends Enum<T>> T choice(Class<T> type, String value, String field) {
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException error) {
            throw invalid(field, "参数值无效");
        }
    }

    private static long id(String value, String field) {
        if (!ID.matcher(value).matches()) {
            throw invalid(field, "标识格式无效");
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw invalid(field, "标识超出有效范围");
        }
    }

    private static BusinessException invalid(String field, String reason) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, reason,
            problem -> problem.setFieldErrors(List.of(new FieldError(field, reason))));
    }
}
