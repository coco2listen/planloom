package com.planloom.rule.controller;

import com.planloom.common.result.Result;
import com.planloom.rule.model.dto.ChangeRuleScopeDTO;
import com.planloom.rule.model.dto.CreateRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDTO;
import com.planloom.rule.model.dto.UpdateRuleTextDTO;
import com.planloom.rule.model.vo.RuleListVO;
import com.planloom.rule.model.vo.RuleVO;
import com.planloom.rule.model.vo.RuleWriteOutcomeVO;
import com.planloom.rule.service.RuleCoreService;
import com.planloom.rule.service.RuleService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class RuleController {
    private static final String INCLUDE_DISABLED = "true";
    private static final String EXCLUDE_DISABLED = "false";
    private static final java.util.regex.Pattern DATE_PATTERN =
        java.util.regex.Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
    private final RuleService rules;

    @GetMapping("/rules")
    public Result<RuleListVO> listRules(
        @RequestParam MultiValueMap<String, String> query) {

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
        return Result.success(rules.list(date, RuleCoreService.parseIds(goals), Boolean.parseBoolean(disabled)));
    }

    @PostMapping("/rules")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<RuleWriteOutcomeVO> createRule(
        @Valid @RequestBody CreateRuleDTO input) {

        return Result.success(rules.create(input));
    }

    @PatchMapping("/rules/{ruleId}")
    public Result<RuleVO> updateRuleText(
        @PathVariable String ruleId,
        @Valid @RequestBody UpdateRuleTextDTO input) {

        return Result.success(rules.update(id(ruleId), input));
    }

    @PutMapping("/rules/{ruleId}/scope")
    public Result<RuleWriteOutcomeVO> changeRuleScope(
        @PathVariable String ruleId,
        @Valid @RequestBody ChangeRuleScopeDTO input) {

        return Result.success(rules.scope(id(ruleId), input));
    }

    @PostMapping("/rules/{ruleId}/disable")
    public Result<RuleWriteOutcomeVO> disableRule(
        @PathVariable String ruleId) {

        return Result.success(rules.disable(id(ruleId)));
    }

    @PostMapping("/rules/{ruleId}/enable")
    public Result<RuleWriteOutcomeVO> enableRule(
        @PathVariable String ruleId,
        @Valid @RequestBody EnableRuleDTO input) {

        return Result.success(rules.enable(id(ruleId), input));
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
}
