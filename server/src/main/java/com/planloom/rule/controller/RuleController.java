package com.planloom.rule.controller;

import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.AuditService;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.rule.model.dto.ChangeRuleScopeDTO;
import com.planloom.rule.model.dto.CreateRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDraftDTO;
import com.planloom.rule.model.dto.RuleMajorActionDTO;
import com.planloom.rule.model.dto.RuleScopeDraftDTO;
import com.planloom.rule.model.dto.UpdateRuleTextDTO;
import com.planloom.rule.model.vo.RuleListVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO;
import com.planloom.rule.model.vo.RuleVO;
import com.planloom.rule.model.vo.RuleWriteOutcomeVO;
import com.planloom.rule.service.RuleCoreService;
import com.planloom.rule.service.RuleService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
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
import org.springframework.web.bind.annotation.RestController;

/**
 * 双渠道读取、MCP 创建与 Web 审核规则。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class RuleController {
    private static final String INCLUDE_DISABLED = "true";
    private static final String EXCLUDE_DISABLED = "false";
    private static final java.util.regex.Pattern DATE_PATTERN =
        java.util.regex.Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
    private final RuleService rules;

    @McpTool("list_rules")
    @Operation(summary = "读取规则",
        description = "Page use (no date): active and expired rules, plus disabled ones when includeDisabled. Planning use (date given): only rules in effect on that business date: not disabled, date range absent or containing the date (inclusive), and goal set empty on purpose (GLOBAL) or intersecting goalIds; GOAL_SCOPE_EMPTIED rules never match. Without goalIds every rule in effect on the date is returned. goalIds without date, or includeDisabled with date, is 400. Each rule once; no priority, conflict analysis or arbitration (06 Q6). statusCounts ignores filters.")
    @GetMapping("/rules")
    public Result<RuleListVO> listRules(
        @RequestParam MultiValueMap<String, String> query,
        HttpServletRequest request) {

        LocalDate date = date(query);
        String disabled = scalar(query, "includeDisabled");
        List<String> goals = query.get("goalIds");
        boolean goalsWithoutDate = date == null && goals != null;
        boolean disabledWithDate = date != null && disabled != null;
        if (goalsWithoutDate || disabledWithDate) {
            throw RuleCoreService.invalid(date == null ? "goalIds" : "includeDisabled", "规则列表筛选参数组合无效");
        }
        if (disabled != null && !INCLUDE_DISABLED.equals(disabled) && !EXCLUDE_DISABLED.equals(disabled)) {
            throw RuleCoreService.invalid("includeDisabled", "须为 true 或 false");
        }
        return Result.success(rules.list(date, RuleCoreService.parseIds(goals), Boolean.parseBoolean(disabled),
            SecurityConfig.isMcp(request)));
    }

    @McpTool(value = "create_rule", mcpOnly = true)
    @Operation(summary = "新建规则",
        description = "MCP only (ticket 50 Q9). With a date range: a temporary rule is created (201 APPLIED). Without one: a long-term rule needs confirmation, so a RULE_CREATE pending change is created (202) and no rule exists until it is applied.")
    @PostMapping("/rules")
    public ResponseEntity<Result<RuleWriteOutcomeVO>> createRule(
        @Nullable @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody CreateRuleDTO input) {

        return response(rules.create(input, key));
    }

    @McpTool("update_rule_text")
    @Operation(summary = "修改规则正文",
        description = "Update the current rule text through either channel. An actual change records a new version and a body field revision.")
    @PatchMapping("/rules/{ruleId}")
    public ResponseEntity<Result<RuleVO>> updateRuleText(
        @PathVariable String ruleId,
        @Nullable @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody UpdateRuleTextDTO input,
        HttpServletRequest request) {

        Receipt<RuleVO> receipt = rules.update(id(ruleId), input, key, SecurityConfig.isMcp(request));
        ResponseEntity.BodyBuilder response = ResponseEntity.ok();
        if (key != null) {
            response.header(AuditService.OPERATION_ID_HEADER, Long.toString(receipt.operationId()));
        }
        return response.body(Result.success(receipt.body()));
    }

    @Operation(summary = "预览调整规则适用范围",
        description = "Web-only preview.")
    @PostMapping("/rules/{ruleId}/scope/preview")
    public Result<RuleScopePreviewVO> previewRuleScopeChange(
        @PathVariable String ruleId,
        @Valid @RequestBody RuleScopeDraftDTO input) {

        return Result.success(rules.previewScope(id(ruleId), input));
    }

    @McpTool("change_rule_scope")
    @Operation(summary = "调整规则适用范围",
        description = "Major operation: Web executes after preview (200), MCP creates a RULE_SCOPE_CHANGE pending change (202). Replaces the goal set and date range.")
    @PutMapping("/rules/{ruleId}/scope")
    public ResponseEntity<Result<RuleWriteOutcomeVO>> changeRuleScope(
        @PathVariable String ruleId,
        @Nullable @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody ChangeRuleScopeDTO input,
        HttpServletRequest request) {

        return response(rules.scope(id(ruleId), input, key, SecurityConfig.isMcp(request)));
    }

    @Operation(summary = "预览停用规则",
        description = "Web-only preview.")
    @PostMapping("/rules/{ruleId}/disable/preview")
    public Result<RuleStatusPreviewVO> previewRuleDisable(
        @PathVariable String ruleId,
        @Valid @RequestBody VersionedActionDTO input) {

        return Result.success(rules.previewDisable(id(ruleId), input.baseVersion()));
    }

    @McpTool("disable_rule")
    @Operation(summary = "停用规则",
        description = "Major operation; disabled_reason USER. Web 200, MCP 202 (RULE_DISABLE).")
    @PostMapping("/rules/{ruleId}/disable")
    public ResponseEntity<Result<RuleWriteOutcomeVO>> disableRule(
        @PathVariable String ruleId,
        @Nullable @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody RuleMajorActionDTO input,
        HttpServletRequest request) {

        return response(rules.disable(id(ruleId), input, key, SecurityConfig.isMcp(request)));
    }

    @Operation(summary = "预览恢复规则",
        description = "Web-only preview.")
    @PostMapping("/rules/{ruleId}/enable/preview")
    public Result<RuleStatusPreviewVO> previewRuleEnable(
        @PathVariable String ruleId,
        @Valid @RequestBody EnableRuleDraftDTO input) {

        return Result.success(rules.previewEnable(id(ruleId), input));
    }

    @McpTool("enable_rule")
    @Operation(summary = "恢复规则",
        description = "Major operation; restores with current content and scope. A GOAL_SCOPE_EMPTIED rule must get at least one goal in the same transaction and never becomes global (06 Q26.4). Web 200, MCP 202 (RULE_ENABLE).")
    @PostMapping("/rules/{ruleId}/enable")
    public ResponseEntity<Result<RuleWriteOutcomeVO>> enableRule(
        @PathVariable String ruleId,
        @Nullable @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 1, max = 128) String key,
        @Valid @RequestBody EnableRuleDTO input,
        HttpServletRequest request) {

        return response(rules.enable(id(ruleId), input, key, SecurityConfig.isMcp(request)));
    }

    private static long id(String ruleId) {
        return RuleCoreService.parseId(ruleId, "ruleId");
    }

    private static String scalar(MultiValueMap<String, String> query, String key) {
        List<String> values = query.get(key);
        if (values == null) {
            return null;
        }
        if (values.size() != 1 || values.getFirst().isBlank()) {
            throw RuleCoreService.invalid(key, "须提供一个参数值");
        }
        return values.getFirst();
    }

    private static LocalDate date(MultiValueMap<String, String> query) {
        String value = scalar(query, "date");
        if (value == null) {
            return null;
        }
        try {
            if (DATE_PATTERN.matcher(value).matches()) {
                return LocalDate.parse(value);
            }
        } catch (DateTimeParseException error) {
            throw RuleCoreService.invalid("date", "须提供有效的业务日期");
        }
        throw RuleCoreService.invalid("date", "须提供有效的业务日期");
    }

    private static ResponseEntity<Result<RuleWriteOutcomeVO>> response(AuditService.Replay<RuleWriteOutcomeVO> result) {
        Result<RuleWriteOutcomeVO> body = result.status() == HttpStatus.ACCEPTED.value() ? Result.pending(result.body())
            : Result.success(result.body());
        return ResponseEntity.status(result.status()).body(body);
    }
}
