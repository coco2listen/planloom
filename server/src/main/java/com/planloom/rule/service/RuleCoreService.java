package com.planloom.rule.service;

import cn.hutool.core.collection.ListUtil;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.model.entity.Goal;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.mapper.RuleMapper.ReferencedGoal;
import com.planloom.rule.model.entity.Rule;
import com.planloom.rule.model.entity.Rule.DisabledReason;
import com.planloom.rule.model.entity.Rule.Status;
import com.planloom.rule.model.vo.RuleScopeVO;
import com.planloom.rule.model.vo.RuleScopeVO.Kind;
import com.planloom.rule.model.vo.RuleScopeVO.RuleGoalVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RuleCoreService {
    public static final int BATCH_SIZE = 1000;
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
        if (hasInvalidGoal(scope.goalIds())) {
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
        validateChangedGoals(scope.goalIds());
        List<Long> currentGoals = mapper.scopeGoals(List.of(id)).stream().map(RuleMapper.RuleGoal::goalId).toList();
        Scope before = new Scope(currentGoals, rule.dateFrom(), rule.dateTo());
        if (before.equals(scope)) {
            return;
        }
        mapper.update(Wrappers.<Rule>update().eq("id", id).set("date_from", scope.dateFrom())
            .set("date_to", scope.dateTo()).set("updated_at", now.toEpochMilli()));
        if (!currentGoals.equals(scope.goalIds())) {
            mapper.deleteGoals(id);
            replaceGoals(id, scope.goalIds());
        }
    }

    public void disable(long id, Instant now) {
        requireStatus(id, Status.ACTIVE);
        setStatus(id, Status.DISABLED, DisabledReason.USER, now);
    }

    public void enable(long id, List<Long> goalIds, Instant now) {
        Rule rule = requireStatus(id, Status.DISABLED);
        boolean reselect = rule.disabledReason() == DisabledReason.GOAL_SCOPE_EMPTIED;
        if (reselect && goalIds.isEmpty()) {
            throw scopeInvalid("恢复规则时至少选择一个目标");
        }
        if (!reselect && !goalIds.isEmpty()) {
            throw scopeInvalid("此规则恢复时沿用当前适用范围");
        }
        if (reselect) {
            validateChangedGoals(goalIds);
            replaceGoals(id, goalIds);
        }
        setStatus(id, Status.ACTIVE, null, now);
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
        Kind kind = rule.dateFrom() != null ? Kind.TEMPORARY : goals.isEmpty() ? Kind.GLOBAL : Kind.LONG_TERM;
        if (rule.disabledReason() == DisabledReason.GOAL_SCOPE_EMPTIED) {
            kind = Kind.GOAL_SCOPE_EMPTIED;
        }
        return new RuleScopeVO(goals.stream().map(goal -> new RuleGoalVO(
            new PreviewRefVO(RefTargetType.GOAL, Long.toString(goal.goalId()), goal.name(), false), goal.status()))
            .toList(), rule.dateFrom(), rule.dateTo(), kind);
    }

    private Rule requireStatus(long id, Status status) {
        Rule rule = require(id);
        if (rule.status() != status) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                status == Status.ACTIVE ? "规则已停用，请先恢复" : "规则尚未停用");
        }
        return rule;
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void unlinkDeletedGoal(long goalId, Instant now) {
        mapper.disableRulesLosingLastGoal(goalId, now.toEpochMilli());
    }

    private void setStatus(long id, Status status, DisabledReason reason, Instant now) {
        mapper.update(Wrappers.<Rule>update().eq("id", id).set("status", status)
            .set("disabled_reason", reason).set("updated_at", now.toEpochMilli()));
    }

    private void replaceGoals(long id, List<Long> goalIds) {
        for (List<Long> batch : ListUtil.partition(goalIds, BATCH_SIZE)) {
            mapper.insertGoals(id, batch);
        }
    }

    private void validateChangedGoals(List<Long> goalIds) {
        if (hasInvalidGoal(goalIds)) {
            throw scopeInvalid("适用范围中的目标已取消或不存在");
        }
    }

    private boolean hasInvalidGoal(List<Long> goalIds) {
        for (List<Long> batch : ListUtil.partition(goalIds, BATCH_SIZE)) {
            List<ReferencedGoal> goals = mapper.lookupGoals(batch);
            if (goals.size() != batch.size()
                || goals.stream().anyMatch(goal -> goal.status() == Goal.Status.CANCELLED)) {
                return true;
            }
        }
        return false;
    }

    private static BusinessException scopeInvalid(String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.RULE_SCOPE_INVALID, detail);
    }

    public record Scope(List<Long> goalIds, LocalDate dateFrom, LocalDate dateTo) {
    }
}
