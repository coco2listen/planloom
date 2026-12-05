package com.planloom.rule.service;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.mapper.RuleMapper.ReferencedGoal;
import com.planloom.rule.mapper.RuleMapper.RuleGoal;
import com.planloom.rule.model.entity.Rule;
import com.planloom.rule.model.entity.Rule.DisabledReason;
import com.planloom.rule.model.entity.Rule.Status;
import com.planloom.rule.model.vo.RuleScopeVO;
import com.planloom.rule.model.vo.RuleScopeVO.Kind;
import com.planloom.rule.model.vo.RuleScopeVO.RuleGoalVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class RuleCoreService {
    private static final java.util.regex.Pattern ID_PATTERN = java.util.regex.Pattern.compile("[0-9]{1,19}");
    private final RuleMapper mapper;
    private final IdentifierGenerator ids;

    public Rule require(long id) {
        Rule rule = mapper.selectById(id);
        if (rule == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到规则");
        }
        return rule;
    }

    public long create(String body, Scope scope, Instant now) {
        if (hasInvalidGoal(scope)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID,
                "适用范围中的目标已取消或不存在");
        }
        long id = ids.nextId(Rule.class).longValue();
        long time = now.toEpochMilli();
        mapper.insert(new Rule(id, body, scope.dateFrom(), scope.dateTo(), Status.ACTIVE, null, time, time));
        replaceGoals(id, scope.goalIds());
        return id;
    }

    public void changeScope(long id, Scope scope, Instant now) {
        Rule rule = requireStatus(id, Status.ACTIVE);
        validateChangedScope(scope);
        modifyRule(rule, storedScope(rule, currentGoals(id)), scope, Status.ACTIVE, null, now);
    }

    public void disable(long id, Instant now) {
        Rule rule = requireStatus(id, Status.ACTIVE);
        Scope scope = storedScope(rule, currentGoals(id));
        modifyRule(rule, scope, scope, Status.DISABLED, DisabledReason.USER, now);
    }

    public void enable(long id, List<Long> goalIds, Instant now) {
        Rule rule = requireStatus(id, Status.DISABLED);
        Scope before = storedScope(rule, currentGoals(id));
        boolean reselect = rule.disabledReason() == DisabledReason.GOAL_SCOPE_EMPTIED;
        if (reselect && goalIds.isEmpty()) {
            throw scopeInvalid("恢复规则时至少选择一个目标");
        }
        if (!reselect && !goalIds.isEmpty()) {
            throw scopeInvalid("此规则恢复时沿用当前适用范围");
        }
        Scope scope = before;
        if (reselect) {
            scope = new Scope(goalIds, rule.dateFrom(), rule.dateTo());
            validateChangedScope(scope);
        }
        modifyRule(rule, before, scope, Status.ACTIVE, null, now);
    }

    public static Scope scope(List<String> goalIds, JsonNullable<LocalDate> from, JsonNullable<LocalDate> to) {
        if (from == null || !from.isPresent()) {
            throw invalid("dateFrom", "必须提交开始日期，未指定时传 null");
        }
        if (to == null || !to.isPresent()) {
            throw invalid("dateTo", "必须提交结束日期，未指定时传 null");
        }
        LocalDate start = from.get();
        LocalDate end = to.get();
        boolean reversed = start != null && end != null && start.isAfter(end);
        if ((start == null) != (end == null) || reversed) {
            throw scopeInvalid("须设置完整日期区间，且结束日期不能早于开始日期");
        }
        return new Scope(parseIds(goalIds), start, end);
    }

    public static List<Long> parseIds(List<String> values) {
        if (values == null) {
            return List.of();
        }
        List<Long> result = values.stream().map(value -> parseId(value, "goalIds")).distinct().sorted().toList();
        if (result.size() != values.size()) {
            throw invalid("goalIds", "目标标识不能重复");
        }
        return result;
    }

    public static long parseId(String value, String field) {
        try {
            if (ID_PATTERN.matcher(value).matches()) {
                return Long.parseLong(value);
            }
        } catch (NumberFormatException error) {
            throw invalid(field, "标识无效");
        }
        throw invalid(field, "标识无效");
    }

    public static BusinessException invalid(String field, String detail) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, detail,
            problem -> problem.setFieldErrors(List.of(new FieldError(field, detail))));
    }

    public static RuleScopeVO viewScope(Rule rule, List<ReferencedGoal> goals) {
        return viewScope(storedScope(rule, goals), goals, rule.disabledReason());
    }

    private Rule requireStatus(long id, Status status) {
        Rule rule = require(id);
        if (rule.status() != status) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                status == Status.ACTIVE ? "规则已停用，请先恢复" : "规则尚未停用");
        }
        return rule;
    }

    public void unlinkDeletedGoal(long goalId, Instant now) {
        List<Long> affected = mapper.rulesScopedToGoal(goalId);
        if (affected.isEmpty()) {
            return;
        }
        Map<Long, List<Long>> goals = mapper.scopeGoals(affected.toString()).stream()
            .collect(Collectors.groupingBy(RuleGoal::ruleId,
                Collectors.mapping(RuleGoal::goalId, Collectors.toList())));
        for (Rule rule : mapper.selectByIds(affected)) {
            Scope before = new Scope(goals.get(rule.id()), rule.dateFrom(), rule.dateTo());
            List<Long> remaining = before.goalIds().stream().filter(goal -> goal != goalId).toList();
            Scope after = new Scope(remaining, before.dateFrom(), before.dateTo());
            boolean emptied = remaining.isEmpty();
            modifyRule(rule, before, after, emptied ? Status.DISABLED : rule.status(),
                emptied ? DisabledReason.GOAL_SCOPE_EMPTIED : rule.disabledReason(), now);
        }
    }

    private void modifyRule(Rule rule, Scope before, Scope scope, Status status, DisabledReason disabledReason,
        Instant now) {
        if (before.equals(scope) && status == rule.status() && disabledReason == rule.disabledReason()) {
            return;
        }
        long id = rule.id();
        mapper.updateById(new Rule(id, rule.body(), scope.dateFrom(), scope.dateTo(), status, disabledReason,
            rule.createdAt(), now.toEpochMilli()));
        if (!before.goalIds().equals(scope.goalIds())) {
            mapper.deleteGoals(id);
            replaceGoals(id, scope.goalIds());
        }
    }

    private void replaceGoals(long id, List<Long> goalIds) {
        if (!goalIds.isEmpty()) {
            mapper.insertGoals(id, goalIds);
        }
    }

    private List<ReferencedGoal> currentGoals(long id) {
        return mapper.scopeGoals("[" + id + "]").stream()
            .map(goal -> new ReferencedGoal(goal.goalId(), goal.name(), goal.status())).toList();
    }

    private void validateChangedScope(Scope scope) {
        if (hasInvalidGoal(scope)) {
            throw scopeInvalid("适用范围中的目标已取消或不存在");
        }
    }

    private boolean hasInvalidGoal(Scope scope) {
        if (scope.goalIds().isEmpty()) {
            return false;
        }
        List<ReferencedGoal> goals = mapper.lookupGoals(scope.goalIds());
        return goals.size() != scope.goalIds().size() || goals.stream().anyMatch(RuleCoreService::cancelled);
    }

    private static boolean cancelled(ReferencedGoal goal) {
        return goal.status() == com.planloom.goal.model.entity.Goal.Status.CANCELLED;
    }

    private static Scope storedScope(Rule rule, List<ReferencedGoal> goals) {
        return new Scope(goals.stream().map(ReferencedGoal::goalId).toList(), rule.dateFrom(), rule.dateTo());
    }

    private static RuleScopeVO viewScope(Scope scope, List<ReferencedGoal> goals, DisabledReason reason) {
        Kind kind = scope.dateFrom() != null ? Kind.TEMPORARY : goals.isEmpty() ? Kind.GLOBAL : Kind.LONG_TERM;
        if (reason == DisabledReason.GOAL_SCOPE_EMPTIED) {
            kind = Kind.GOAL_SCOPE_EMPTIED;
        }
        return new RuleScopeVO(goals.stream().map(goal -> new RuleGoalVO(
            new PreviewRefVO(RefTargetType.GOAL, Long.toString(goal.goalId()), goal.name(), false), goal.status()))
            .toList(), scope.dateFrom(), scope.dateTo(), kind);
    }

    private static BusinessException scopeInvalid(String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.RULE_SCOPE_INVALID, detail);
    }

    public record Scope(List<Long> goalIds, LocalDate dateFrom, LocalDate dateTo) {
    }
}
