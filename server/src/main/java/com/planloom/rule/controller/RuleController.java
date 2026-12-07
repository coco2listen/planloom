package com.planloom.rule.controller;

import com.planloom.common.result.Result;
import com.planloom.common.web.ListQueryParameters;
import com.planloom.rule.model.dto.RuleRequestDTO.ChangeRuleScopeDTO;
import com.planloom.rule.model.dto.RuleRequestDTO.CreateRuleDTO;
import com.planloom.rule.model.dto.RuleRequestDTO.EnableRuleDTO;
import com.planloom.rule.model.dto.RuleRequestDTO.UpdateRuleTextDTO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleListVO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleVO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleWriteOutcomeVO;
import com.planloom.rule.service.RuleService;
import jakarta.validation.Valid;
import java.time.LocalDate;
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
@RequestMapping("/api/rules")
@RequiredArgsConstructor
public class RuleController {
    private static final String INCLUDE_DISABLED = "true";
    private static final String EXCLUDE_DISABLED = "false";
    private final RuleService rules;

    @GetMapping
    public Result<RuleListVO> listRules(
        @RequestParam MultiValueMap<String, String> query) {

        LocalDate date = ListQueryParameters.date(query, "date");
        String disabled = ListQueryParameters.scalar(query, "includeDisabled");
        List<String> goals = query.get("goalIds");
        boolean invalidPair = (date == null && goals != null) || (date != null && disabled != null);
        if (invalidPair) {
            throw RuleService.invalid(date == null ? "goalIds" : "includeDisabled", "规则列表筛选参数组合无效");
        }
        if (disabled != null && !INCLUDE_DISABLED.equals(disabled) && !EXCLUDE_DISABLED.equals(disabled)) {
            throw RuleService.invalid("includeDisabled", "须为 true 或 false");
        }
        return Result.success(rules.list(date, RuleService.parseIds(goals), Boolean.parseBoolean(disabled)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Result<RuleWriteOutcomeVO> createRule(
        @Valid @RequestBody CreateRuleDTO input) {

        return Result.success(rules.create(input));
    }

    @PatchMapping("/{ruleId}")
    public Result<RuleVO> updateRuleText(
        @PathVariable String ruleId,
        @Valid @RequestBody UpdateRuleTextDTO input) {

        return Result.success(rules.update(RuleService.parseId(ruleId, "ruleId"), input));
    }

    @PutMapping("/{ruleId}/scope")
    public Result<RuleWriteOutcomeVO> changeRuleScope(
        @PathVariable String ruleId,
        @Valid @RequestBody ChangeRuleScopeDTO input) {

        return Result.success(rules.scope(RuleService.parseId(ruleId, "ruleId"), input));
    }

    @PostMapping("/{ruleId}/disable")
    public Result<RuleWriteOutcomeVO> disableRule(
        @PathVariable String ruleId) {

        return Result.success(rules.disable(RuleService.parseId(ruleId, "ruleId")));
    }

    @PostMapping("/{ruleId}/enable")
    public Result<RuleWriteOutcomeVO> enableRule(
        @PathVariable String ruleId,
        @Valid @RequestBody EnableRuleDTO input) {

        return Result.success(rules.enable(RuleService.parseId(ruleId, "ruleId"), input));
    }
}
