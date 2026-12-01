package com.planloom.rule.service;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.FieldEdits;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.pendingchange.service.PendingChangeExecutor.Prepared;
import com.planloom.pendingchange.service.PendingChangeExecutor.Execution;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.mapper.RuleMapper.ReferencedGoal;
import com.planloom.rule.mapper.RuleMapper.RuleGoal;
import com.planloom.rule.model.entity.Rule;
import com.planloom.rule.model.entity.Rule.DisabledReason;
import com.planloom.rule.model.entity.Rule.Status;
import com.planloom.rule.model.vo.RuleCreatePreviewVO;
import com.planloom.rule.model.vo.RuleCreatePreviewVO.CreateProposalVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO.ScopeProposalVO;
import com.planloom.rule.model.vo.RuleScopeVO;
import com.planloom.rule.model.vo.RuleScopeVO.Kind;
import com.planloom.rule.model.vo.RuleScopeVO.RuleGoalVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO.DisableProposalVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO.EnableProposalVO;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 在调用方的事务内计算规则影响、执行已确认变更并记录字段修订。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class RuleCoreService {
    /** 审计记录中的规则实体类型。 */
    public static final String TYPE = "RULE";
    private static final java.util.regex.Pattern ID_PATTERN = java.util.regex.Pattern.compile("[0-9]{1,19}");
    private final RuleMapper mapper;
    private final AuditService audit;
    private final IdentifierGenerator ids;

    public Rule require(long id) {
        Rule rule = mapper.selectById(id);
        if (rule == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到规则");
        }
        return rule;
    }

    public void checkVersion(Rule rule, long version) {
        if (rule.version() != version) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "规则版本已变化",
                problem -> problem.setVersionConflict(
                    new VersionConflict(rule.version(), VersionConflict.OperationEnum.MODIFY, List.of())));
        }
    }

    public Prepared<CreateProposalVO> prepareCreate(Create payload, Instant now) {
        List<ReferencedGoal> goals = resolve(payload.scope());
        RuleScopeVO scope = viewScope(payload.scope(), goals, null);
        String basis = audit.previewBasis("createRule", List.of(payload, facts(goals)));
        return prepared(new CreateProposalVO(new RuleCreatePreviewVO(basis, payload.body(), scope)),
            null, operation -> createRule(payload, operation, now));
    }

    public Prepared<ScopeProposalVO> prepareScope(long id, Scope payload, Instant now) {
        Rule rule = requireStatus(id, Status.ACTIVE);
        RuleScopeVO before = viewScope(rule, currentGoals(id));
        List<ReferencedGoal> goals = resolve(payload);
        RuleScopeVO after = viewScope(payload, goals, null);
        String basis = audit.previewBasis("changeRuleScope", List.of(id, rule.version(), payload, facts(goals)));
        RuleScopePreviewVO preview = new RuleScopePreviewVO(basis, ruleRef(rule), before, after,
            difference(after, before), difference(before, after));
        return prepared(new ScopeProposalVO(preview), rule,
            operation -> modifyRule(rule, payload, Status.ACTIVE, null, operation, now));
    }

    public Prepared<DisableProposalVO> prepareDisable(long id, Instant now) {
        Rule rule = requireStatus(id, Status.ACTIVE);
        List<ReferencedGoal> goals = currentGoals(id);
        RuleStatusPreviewVO preview = statusPreview("disableRule", rule, Status.DISABLED, storedScope(rule, goals),
            goals);
        return prepared(new DisableProposalVO(preview), rule,
            operation -> modifyRule(rule, storedScope(rule, goals), Status.DISABLED, DisabledReason.USER, operation,
                now));
    }

    public Prepared<EnableProposalVO> prepareEnable(long id, Enable payload, Instant now) {
        Rule rule = requireStatus(id, Status.DISABLED);
        List<ReferencedGoal> current = currentGoals(id);
        Scope scope = storedScope(rule, current);
        boolean reselect = rule.disabledReason() == DisabledReason.GOAL_SCOPE_EMPTIED;
        if (reselect && payload.goalIds().isEmpty()) {
            throw scopeInvalid("恢复规则时至少选择一个目标");
        }
        if (!reselect && !payload.goalIds().isEmpty()) {
            throw scopeInvalid("此规则恢复时沿用当前适用范围");
        }
        if (reselect) {
            scope = new Scope(payload.goalIds(), rule.dateFrom(), rule.dateTo());
        }
        Scope next = scope;
        RuleStatusPreviewVO preview = statusPreview("enableRule", rule, Status.ACTIVE, next,
            reselect ? resolve(next) : current);
        return prepared(new EnableProposalVO(preview), rule,
            operation -> modifyRule(rule, next, Status.ACTIVE, null, operation, now));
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

    private RuleStatusPreviewVO statusPreview(String operation, Rule rule, Status to, Scope scope,
        List<ReferencedGoal> goals) {
        String basis = audit.previewBasis(operation, List.of(rule.id(), rule.version(), scope, facts(goals)));
        return new RuleStatusPreviewVO(basis, ruleRef(rule), rule.status(), to, viewScope(scope, goals, null));
    }

    private static <V extends PendingChangePreviewVO> Prepared<V> prepared(V preview, Rule rule,
        Execution execution) {
        SortedMap<String, Long> versions = new TreeMap<>();
        if (rule != null) {
            versions.put(TYPE + ":" + rule.id(), rule.version());
        }
        return new Prepared<>(preview, versions, null, null, execution);
    }

    private static Map<Long, com.planloom.goal.model.entity.Goal.Status> facts(List<ReferencedGoal> goals) {
        Map<Long, com.planloom.goal.model.entity.Goal.Status> statuses = new TreeMap<>();
        goals.forEach(goal -> statuses.put(goal.goalId(), goal.status()));
        return statuses;
    }

    private long createRule(Create payload, long operation, Instant now) {
        long id = ids.nextId(TYPE).longValue();
        Scope scope = payload.scope();
        long time = now.toEpochMilli();
        mapper
            .insert(new Rule(id, payload.body(), scope.dateFrom(), scope.dateTo(), Status.ACTIVE, null, 0, time, time));
        replaceGoals(id, scope.goalIds());
        audit.revision(operation, TYPE, id, 0, "body", null, payload.body());
        audit.revision(operation, TYPE, id, 0, "scope", null, scope);
        audit.revision(operation, TYPE, id, 0, "status", null, Status.ACTIVE);
        return id;
    }

    /**
     * @param goalId 待删除的目标
     * @return 删除会改变适用范围的规则
     */
    public List<GoalScopeChange> affectedByGoalDeletion(long goalId) {
        List<Long> affected = mapper.rulesScopedToGoal(goalId);
        if (affected.isEmpty()) {
            return List.of();
        }
        Map<Long, List<Long>> goals = mapper.scopeGoals(affected.toString()).stream()
            .collect(
                Collectors.groupingBy(RuleGoal::ruleId, Collectors.mapping(RuleGoal::goalId, Collectors.toList())));
        return mapper.selectByIds(affected).stream().sorted(Comparator.comparingLong(Rule::id)).map(rule -> {
            Scope scope = new Scope(goals.get(rule.id()), rule.dateFrom(), rule.dateTo());
            return new GoalScopeChange(rule, scope,
                new Scope(scope.goalIds().stream().filter(goal -> goal != goalId).toList(),
                    scope.dateFrom(), scope.dateTo()));
        }).toList();
    }

    /**
     * @param goalId 待删除的目标
     * @param operation 删除操作
     * @param now 操作时刻
     */
    public void unlinkDeletedGoal(long goalId, long operation, Instant now) {
        for (GoalScopeChange change : affectedByGoalDeletion(goalId)) {
            Rule rule = change.rule();
            boolean emptied = change.remaining().goalIds().isEmpty();
            modifyRule(rule, change.original(), change.remaining(), emptied ? Status.DISABLED : rule.status(),
                emptied ? DisabledReason.GOAL_SCOPE_EMPTIED : rule.disabledReason(), operation, now);
        }
    }

    /** 删除目标会改变适用范围的规则及其删除前后的范围。 */
    public record GoalScopeChange(Rule rule, Scope original, Scope remaining) {
        /** @return 适用范围将变化的规则引用 */
        public PreviewRefVO ref() {
            return ruleRef(rule);
        }
    }

    private long modifyRule(Rule rule, Scope scope, Status status, DisabledReason disabledReason, long operation,
        Instant now) {
        return modifyRule(rule, storedScope(rule, currentGoals(rule.id())), scope, status, disabledReason, operation,
            now);
    }

    private long modifyRule(Rule rule, Scope before, Scope scope, Status status, DisabledReason disabledReason,
        long operation, Instant now) {
        if (before.equals(scope) && status == rule.status()) {
            return rule.id();
        }
        long id = rule.id();
        long version = rule.version() + 1;
        mapper.updateById(new Rule(id, rule.body(), scope.dateFrom(), scope.dateTo(), status, disabledReason, version,
            rule.createdAt(), now.toEpochMilli()));
        if (!before.goalIds().equals(scope.goalIds())) {
            mapper.deleteGoals(id);
            replaceGoals(id, scope.goalIds());
        }
        if (!before.equals(scope)) {
            audit.revision(operation, TYPE, id, version, "scope", before, scope);
        }
        FieldEdits fields = new FieldEdits();
        fields.submit("status", rule.status(), status);
        fields.submitNullable("disabledReason", rule.disabledReason(), JsonNullable.of(disabledReason));
        fields.revise(audit, operation, TYPE, id, version);
        return id;
    }

    private void replaceGoals(long id, List<Long> goalIds) {
        if (!goalIds.isEmpty()) {
            mapper.insertGoals(id, goalIds);
        }
    }

    private List<ReferencedGoal> currentGoals(long id) {
        return mapper.scopeGoals("[" + id + "]").stream()
            .map(goal -> new ReferencedGoal(goal.goalId(), goal.name(), goal.status(), goal.version())).toList();
    }

    private List<ReferencedGoal> resolve(Scope scope) {
        if (scope.goalIds().isEmpty()) {
            return List.of();
        }
        List<ReferencedGoal> goals = mapper.lookupGoals(scope.goalIds());
        if (goals.size() != scope.goalIds().size() || goals.stream().anyMatch(RuleCoreService::cancelled)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID,
                "适用范围中的目标已取消或不存在");
        }
        return goals;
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

    private static List<PreviewRefVO> difference(RuleScopeVO left, RuleScopeVO right) {
        List<String> excluded = right.goals().stream().map(goal -> goal.goal().id()).toList();
        return left.goals().stream().map(RuleGoalVO::goal).filter(goal -> !excluded.contains(goal.id())).toList();
    }

    private static PreviewRefVO ruleRef(Rule rule) {
        return new PreviewRefVO(RefTargetType.RULE, Long.toString(rule.id()), rule.body(), false);
    }

    private static BusinessException scopeInvalid(String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.RULE_SCOPE_INVALID, detail);
    }

    /** 用标识和业务日期保存适用范围，包括写入的字段修订。 */
    public record Scope(List<Long> goalIds,
        @com.fasterxml.jackson.annotation.JsonSetter(
            nulls = com.fasterxml.jackson.annotation.Nulls.SET) LocalDate dateFrom,
        @com.fasterxml.jackson.annotation.JsonSetter(
            nulls = com.fasterxml.jackson.annotation.Nulls.SET) LocalDate dateTo) {
    }

    /** 创建提议的类型化参数。 */
    public record Create(String body, Scope scope) {
    }

    /** 停用无需附加业务参数。 */
    public record Disable() {
    }

    /** 恢复前仅在原目标集合清空时需要提供新目标。 */
    public record Enable(List<Long> goalIds) {
    }
}
