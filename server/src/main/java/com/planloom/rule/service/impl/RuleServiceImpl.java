package com.planloom.rule.service.impl;

import cn.hutool.core.collection.ListUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.patch.FieldEdits;
import com.planloom.goal.model.entity.Goal;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.mapper.RuleMapper.ReferencedGoal;
import com.planloom.rule.model.dto.ChangeRuleScopeDTO;
import com.planloom.rule.model.dto.CreateRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDTO;
import com.planloom.rule.model.dto.UpdateRuleTextDTO;
import com.planloom.rule.model.entity.Rule;
import com.planloom.rule.model.entity.Rule.Status;
import com.planloom.rule.model.vo.RuleListVO;
import com.planloom.rule.model.vo.RuleListVO.RuleStatusCountsVO;
import com.planloom.rule.model.vo.RuleVO;
import com.planloom.rule.model.vo.RuleVO.Action;
import com.planloom.rule.model.vo.RuleVO.BlockReason;
import com.planloom.rule.model.vo.RuleVO.DisplayStatus;
import com.planloom.rule.model.vo.RuleVO.RuleBlockedActionVO;
import com.planloom.rule.model.vo.RuleWriteOutcomeVO;
import com.planloom.rule.service.RuleCoreService;
import com.planloom.rule.service.RuleCoreService.Scope;
import com.planloom.rule.service.RuleService;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RuleServiceImpl implements RuleService {
    private final RuleMapper mapper;
    private final RuleCoreService core;
    private final BusinessDayService days;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public RuleListVO list(LocalDate date, List<Long> goals, boolean includeDisabled) {
        LocalDate today = days.today();
        QueryWrapper<Rule> query = Wrappers.<Rule>query().orderByDesc("updated_at", "id");
        if (date != null) {
            query.eq("status", Status.ACTIVE)
                .and(range -> range.isNull("date_from").or()
                    .le("date_from", date).ge("date_to", date));
        } else if (!includeDisabled) {
            query.eq("status", Status.ACTIVE);
        }
        List<Rule> rules = mapper.selectList(query);
        List<RuleVO> items = views(rules, today, date == null ? null : Set.copyOf(goals));
        Map<String, Integer> counts = mapper.statusCounts(today).stream()
            .collect(Collectors.toMap(RuleMapper.StatusCount::status, RuleMapper.StatusCount::count));
        return new RuleListVO(items, items.size(), new RuleStatusCountsVO(
            counts.getOrDefault("ACTIVE", 0), counts.getOrDefault("EXPIRED", 0), counts.getOrDefault("DISABLED", 0)));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public RuleWriteOutcomeVO create(CreateRuleDTO input) {
        Scope scope = RuleCoreService.scope(input.goalIds(), input.dateFrom(), input.dateTo());
        Instant now = clock.instant();
        long id = core.create(input.body(), scope, now);
        return RuleWriteOutcomeVO.applied(readRule(id, now));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public RuleVO update(long id, UpdateRuleTextDTO input) {
        Rule rule = core.require(id);
        if (rule.status() == Status.DISABLED) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, "规则已停用，请先恢复");
        }
        FieldEdits fields = new FieldEdits();
        String body = fields.submit("body", rule.body(), input.body());
        fields.requireSubmitted();
        Instant now = clock.instant();
        if (fields.changed()) {
            mapper.updateById(new Rule(id, body, rule.dateFrom(), rule.dateTo(), rule.status(), rule.disabledReason(),
                rule.createdAt(), now.toEpochMilli()));
        }
        return readRule(id, now);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public RuleWriteOutcomeVO scope(long id, ChangeRuleScopeDTO input) {
        Scope scope = RuleCoreService.scope(input.goalIds(), input.dateFrom(), input.dateTo());
        Instant now = clock.instant();
        core.changeScope(id, scope, now);
        return RuleWriteOutcomeVO.applied(readRule(id, now));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public RuleWriteOutcomeVO disable(long id) {
        Instant now = clock.instant();
        core.disable(id, now);
        return RuleWriteOutcomeVO.applied(readRule(id, now));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public RuleWriteOutcomeVO enable(long id, EnableRuleDTO input) {
        Instant now = clock.instant();
        core.enable(id, RuleCoreService.parseIds(input.goalIds()), now);
        return RuleWriteOutcomeVO.applied(readRule(id, now));
    }

    private RuleVO readRule(long id, Instant now) {
        return views(List.of(core.require(id)), days.currentDate(now), null).getFirst();
    }

    private List<RuleVO> views(List<Rule> rules, LocalDate today, Set<Long> planningGoals) {
        if (rules.isEmpty()) {
            return List.of();
        }
        List<Long> ids = rules.stream().map(Rule::id).toList();
        Map<Long, List<ReferencedGoal>> goals = ListUtil.partition(ids, RuleCoreService.BATCH_SIZE).stream()
            .flatMap(batch -> mapper.scopeGoals(batch).stream()).collect(
                Collectors.groupingBy(RuleMapper.RuleGoal::ruleId,
                    Collectors.mapping(
                        goal -> new ReferencedGoal(goal.goalId(), goal.name(), goal.status()),
                        Collectors.toList())));
        List<Rule> included = planningGoals == null ? rules : rules.stream().filter(rule -> {
            List<ReferencedGoal> scope = goals.getOrDefault(rule.id(), List.of());
            if (scope.isEmpty()) {
                return true;
            }
            return scope.stream().filter(item -> item.status() != Goal.Status.CANCELLED)
                .anyMatch(item -> planningGoals.isEmpty() || planningGoals.contains(item.goalId()));
        }).toList();
        return included.stream().map(rule -> view(rule, today, goals.getOrDefault(rule.id(), List.of())))
            .toList();
    }

    private static RuleVO view(Rule rule, LocalDate today, List<ReferencedGoal> goals) {
        boolean disabled = rule.status() == Status.DISABLED;
        boolean expired = rule.dateTo() != null && rule.dateTo().isBefore(today);
        DisplayStatus display =
            disabled ? DisplayStatus.DISABLED : expired ? DisplayStatus.EXPIRED : DisplayStatus.ACTIVE;
        List<Action> allowed = disabled ? List.of(Action.ENABLE) : List.of(Action.UPDATE_TEXT, Action.CHANGE_SCOPE,
            Action.DISABLE);
        List<RuleBlockedActionVO> blocked = disabled ? allowedWhileEnabled() : List.of();
        Instant disabledAt = disabled ? Instant.ofEpochMilli(rule.updatedAt()) : null;
        return new RuleVO(Long.toString(rule.id()), rule.body(), rule.status(), display, rule.disabledReason(),
            disabledAt, RuleCoreService.viewScope(rule, goals), allowed, blocked);
    }

    private static List<RuleBlockedActionVO> allowedWhileEnabled() {
        return List.of(new RuleBlockedActionVO(Action.UPDATE_TEXT, BlockReason.RULE_DISABLED),
            new RuleBlockedActionVO(Action.CHANGE_SCOPE, BlockReason.RULE_DISABLED),
            new RuleBlockedActionVO(Action.DISABLE, BlockReason.RULE_DISABLED));
    }
}
