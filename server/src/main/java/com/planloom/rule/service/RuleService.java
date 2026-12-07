package com.planloom.rule.service;

import cn.hutool.core.collection.ListUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.patch.FieldEdits;
import com.planloom.common.web.RecordIds;
import com.planloom.goal.model.entity.Goal;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.mapper.RuleMapper.ReferencedGoal;
import com.planloom.rule.model.dto.RuleRequestDTO.ChangeRuleScopeDTO;
import com.planloom.rule.model.dto.RuleRequestDTO.CreateRuleDTO;
import com.planloom.rule.model.dto.RuleRequestDTO.EnableRuleDTO;
import com.planloom.rule.model.dto.RuleRequestDTO.UpdateRuleTextDTO;
import com.planloom.rule.model.entity.Rule;
import com.planloom.rule.model.entity.Rule.DisabledReason;
import com.planloom.rule.model.entity.Rule.Status;
import com.planloom.rule.model.vo.RuleResponseVO.RuleListVO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleListVO.RuleStatusCountsVO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleScopeVO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleScopeVO.Kind;
import com.planloom.rule.model.vo.RuleResponseVO.RuleScopeVO.RuleGoalVO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleVO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleVO.Action;
import com.planloom.rule.model.vo.RuleResponseVO.RuleVO.BlockReason;
import com.planloom.rule.model.vo.RuleResponseVO.RuleVO.DisplayStatus;
import com.planloom.rule.model.vo.RuleResponseVO.RuleVO.RuleBlockedActionVO;
import com.planloom.rule.model.vo.RuleResponseVO.RuleWriteOutcomeVO;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RuleService {
    private static final int BATCH_SIZE = 1000;
    private final RuleMapper mapper;
    private final IdentifierGenerator ids;
    private final BusinessDayService days;
    private final Clock clock;

    @Transactional(readOnly = true)
    public RuleListVO list(LocalDate date, List<Long> goals, boolean includeDisabled) {
        LocalDate today = days.today();
        QueryWrapper<Rule> query = Wrappers.<Rule>query().orderByDesc("updated_at", "id");
        if (date != null) {
            query.eq("status", Status.ACTIVE)
                .and(range -> range.isNull("date_from").or().le("date_from", date).ge("date_to", date));
        } else if (!includeDisabled) {
            query.eq("status", Status.ACTIVE);
        }
        List<RuleVO> items = views(mapper.selectList(query), today, date == null ? null : Set.copyOf(goals));
        Map<String, Integer> counts = mapper.statusCounts(today).stream()
            .collect(Collectors.toMap(RuleMapper.StatusCount::status, RuleMapper.StatusCount::count));
        return new RuleListVO(items, items.size(), new RuleStatusCountsVO(
            counts.getOrDefault("ACTIVE", 0), counts.getOrDefault("EXPIRED", 0), counts.getOrDefault("DISABLED", 0)));
    }

    @Transactional(rollbackFor = Exception.class)
    public RuleWriteOutcomeVO create(CreateRuleDTO input) {
        Scope scope = parseScope(input.goalIds(), input.dateFrom(), input.dateTo());
        if (hasInvalidGoal(scope.goalIds())) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID,
                "适用范围中的目标已取消或不存在");
        }
        Instant now = clock.instant();
        long id = ids.nextId(Rule.class).longValue();
        long time = now.toEpochMilli();
        mapper.insert(new Rule(id, input.body(), scope.dateFrom(), scope.dateTo(), Status.ACTIVE, null, time, time));
        replaceGoals(id, scope.goalIds());
        return RuleWriteOutcomeVO.applied(readRule(id, now));
    }

    @Transactional(rollbackFor = Exception.class)
    public RuleVO update(long id, UpdateRuleTextDTO input) {
        Rule rule = requireStatus(id, Status.ACTIVE);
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

    @Transactional(rollbackFor = Exception.class)
    public RuleWriteOutcomeVO scope(long id, ChangeRuleScopeDTO input) {
        Scope scope = parseScope(input.goalIds(), input.dateFrom(), input.dateTo());
        Rule rule = requireStatus(id, Status.ACTIVE);
        if (hasInvalidGoal(scope.goalIds())) {
            throw scopeInvalid("适用范围中的目标已取消或不存在");
        }
        Instant now = clock.instant();
        List<Long> currentGoals = mapper.scopeGoals(List.of(id)).stream().map(RuleMapper.RuleGoal::goalId).toList();
        if (!new Scope(currentGoals, rule.dateFrom(), rule.dateTo()).equals(scope)) {
            mapper.update(Wrappers.<Rule>update().eq("id", id).set("date_from", scope.dateFrom())
                .set("date_to", scope.dateTo()).set("updated_at", now.toEpochMilli()));
            if (!currentGoals.equals(scope.goalIds())) {
                mapper.deleteGoals(id);
                replaceGoals(id, scope.goalIds());
            }
        }
        return RuleWriteOutcomeVO.applied(readRule(id, now));
    }

    @Transactional(rollbackFor = Exception.class)
    public RuleWriteOutcomeVO disable(long id) {
        requireStatus(id, Status.ACTIVE);
        Instant now = clock.instant();
        setStatus(id, Status.DISABLED, DisabledReason.USER, now);
        return RuleWriteOutcomeVO.applied(readRule(id, now));
    }

    @Transactional(rollbackFor = Exception.class)
    public RuleWriteOutcomeVO enable(long id, EnableRuleDTO input) {
        Rule rule = requireStatus(id, Status.DISABLED);
        List<Long> goalIds = parseIds(input.goalIds());
        boolean reselect = rule.disabledReason() == DisabledReason.GOAL_SCOPE_EMPTIED;
        if (reselect && goalIds.isEmpty()) {
            throw scopeInvalid("恢复规则时至少选择一个目标");
        }
        if (!reselect && !goalIds.isEmpty()) {
            throw scopeInvalid("此规则恢复时沿用当前适用范围");
        }
        if (reselect) {
            if (hasInvalidGoal(goalIds)) {
                throw scopeInvalid("适用范围中的目标已取消或不存在");
            }
            replaceGoals(id, goalIds);
        }
        Instant now = clock.instant();
        setStatus(id, Status.ACTIVE, null, now);
        return RuleWriteOutcomeVO.applied(readRule(id, now));
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void unlinkDeletedGoal(long goalId, Instant now) {
        mapper.disableRulesLosingLastGoal(goalId, now.toEpochMilli());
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
        return RecordIds.parseId(value, () -> invalid(field, "标识无效"));
    }

    public static BusinessException invalid(String field, String detail) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, detail,
            problem -> problem.setFieldErrors(List.of(new FieldError(field, detail))));
    }

    private Rule require(long id) {
        Rule rule = mapper.selectById(id);
        if (rule == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到规则");
        }
        return rule;
    }

    private Rule requireStatus(long id, Status status) {
        Rule rule = require(id);
        if (rule.status() != status) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                status == Status.ACTIVE ? "规则已停用，请先恢复" : "规则尚未停用");
        }
        return rule;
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

    private boolean hasInvalidGoal(List<Long> goalIds) {
        for (List<Long> batch : ListUtil.partition(goalIds, BATCH_SIZE)) {
            List<ReferencedGoal> goals = mapper.lookupGoals(batch);
            if (goals.size() != batch.size() || goals.stream().anyMatch(g -> g.status() == Goal.Status.CANCELLED)) {
                return true;
            }
        }
        return false;
    }

    private RuleVO readRule(long id, Instant now) {
        return views(List.of(require(id)), days.currentDate(now), null).getFirst();
    }

    private List<RuleVO> views(List<Rule> rules, LocalDate today, Set<Long> planningGoals) {
        if (rules.isEmpty()) {
            return List.of();
        }
        List<Long> ruleIds = rules.stream().map(Rule::id).toList();
        Map<Long, List<ReferencedGoal>> goals = ListUtil.partition(ruleIds, BATCH_SIZE).stream()
            .flatMap(batch -> mapper.scopeGoals(batch).stream()).collect(Collectors.groupingBy(
                RuleMapper.RuleGoal::ruleId,
                Collectors.mapping(g -> new ReferencedGoal(g.goalId(), g.name(), g.status()), Collectors.toList())));
        List<Rule> included = planningGoals == null ? rules : rules.stream().filter(rule -> {
            List<ReferencedGoal> scope = goals.getOrDefault(rule.id(), List.of());
            return scope.isEmpty() || matchesGoal(scope, planningGoals);
        }).toList();
        return included.stream().map(rule -> view(rule, today, goals.getOrDefault(rule.id(), List.of()))).toList();
    }

    private static boolean matchesGoal(List<ReferencedGoal> scope, Set<Long> planningGoals) {
        return scope.stream().filter(item -> item.status() != Goal.Status.CANCELLED)
            .anyMatch(item -> planningGoals.isEmpty() || planningGoals.contains(item.goalId()));
    }

    private static RuleVO view(Rule rule, LocalDate today, List<ReferencedGoal> goals) {
        boolean disabled = rule.status() == Status.DISABLED;
        boolean expired = rule.dateTo() != null && rule.dateTo().isBefore(today);
        DisplayStatus display =
            disabled ? DisplayStatus.DISABLED : expired ? DisplayStatus.EXPIRED : DisplayStatus.ACTIVE;
        List<Action> allowed =
            disabled ? List.of(Action.ENABLE) : List.of(Action.UPDATE_TEXT, Action.CHANGE_SCOPE, Action.DISABLE);
        List<RuleBlockedActionVO> blocked = disabled
            ? List.of(new RuleBlockedActionVO(Action.UPDATE_TEXT, BlockReason.RULE_DISABLED),
                new RuleBlockedActionVO(Action.CHANGE_SCOPE, BlockReason.RULE_DISABLED),
                new RuleBlockedActionVO(Action.DISABLE, BlockReason.RULE_DISABLED))
            : List.of();
        Kind kind = rule.disabledReason() == DisabledReason.GOAL_SCOPE_EMPTIED ? Kind.GOAL_SCOPE_EMPTIED
            : rule.dateFrom() != null ? Kind.TEMPORARY : goals.isEmpty() ? Kind.GLOBAL : Kind.LONG_TERM;
        RuleScopeVO scopeVO = new RuleScopeVO(goals.stream().map(goal -> new RuleGoalVO(
            new PreviewRefVO(RefTargetType.GOAL, Long.toString(goal.goalId()), goal.name(), false), goal.status()))
            .toList(),
            rule.dateFrom(), rule.dateTo(), kind);
        return new RuleVO(Long.toString(rule.id()), rule.body(), rule.status(), display, rule.disabledReason(),
            disabled ? Instant.ofEpochMilli(rule.updatedAt()) : null, scopeVO, allowed, blocked);
    }

    private static Scope parseScope(List<String> goalIds, JsonNullable<LocalDate> from, JsonNullable<LocalDate> to) {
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

    private static BusinessException scopeInvalid(String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.RULE_SCOPE_INVALID, detail);
    }

    private record Scope(List<Long> goalIds, LocalDate dateFrom, LocalDate dateTo) {
    }
}
