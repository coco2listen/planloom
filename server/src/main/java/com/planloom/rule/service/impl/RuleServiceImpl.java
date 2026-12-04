package com.planloom.rule.service.impl;

import com.planloom.audit.service.AuditService.Receipt;
import static com.planloom.rule.service.RuleCoreService.parseId;

import com.planloom.rule.service.RuleService;
import com.planloom.rule.service.RuleCoreService;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.FieldEdits;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.model.entity.Goal;
import com.planloom.pendingchange.mapper.PendingChangeMapper;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.pendingchange.service.PendingChangeExecutor.Prepared;
import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.pendingchange.service.PendingChangeService.Proposal;
import com.planloom.rule.mapper.RuleMapper;
import com.planloom.rule.mapper.RuleMapper.Provenance;
import com.planloom.rule.mapper.RuleMapper.ReferencedGoal;
import com.planloom.rule.model.dto.ChangeRuleScopeDTO;
import com.planloom.rule.model.dto.CreateRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDraftDTO;
import com.planloom.rule.model.dto.RuleMajorActionDTO;
import com.planloom.rule.model.dto.RuleScopeDraftDTO;
import com.planloom.rule.model.dto.UpdateRuleTextDTO;
import com.planloom.rule.model.entity.Rule;
import com.planloom.rule.model.entity.Rule.Status;
import com.planloom.rule.model.vo.RuleListVO;
import com.planloom.rule.model.vo.RuleListVO.RuleStatusCountsVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO;
import com.planloom.rule.model.vo.RuleVO;
import com.planloom.rule.model.vo.RuleVO.Action;
import com.planloom.rule.model.vo.RuleVO.BlockReason;
import com.planloom.rule.model.vo.RuleVO.DisplayStatus;
import com.planloom.rule.model.vo.RuleVO.RuleBlockedActionVO;
import com.planloom.rule.model.vo.RuleWriteOutcomeVO;
import com.planloom.rule.service.RuleCoreService.Create;
import com.planloom.rule.service.RuleCoreService.Disable;
import com.planloom.rule.service.RuleCoreService.Enable;
import com.planloom.rule.service.RuleCoreService.Scope;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * 规则读取、编辑与 Web 直接操作及 MCP 提议的事务边界。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class RuleServiceImpl implements RuleService {
    private static final String CREATE = "createRule";
    private static final String UPDATE = "updateRuleText";
    private final RuleMapper mapper;
    private final PendingChangeMapper pendingRows;
    private final RuleCoreService core;
    private final PendingChangeService pending;
    private final AuditService audit;
    private final BusinessDayService days;
    private final Clock clock;
    private final ObjectMapper json;

    @Override
    @Transactional(readOnly = true)
    public RuleListVO list(LocalDate date, List<Long> goals, boolean includeDisabled, boolean mcp) {
        LocalDate today = days.today();
        List<Rule> rules = mapper.list(date, includeDisabled);
        List<PendingChangeVO> proposals = date == null ? pending.forRules(mcp) : List.of();
        List<RuleVO> items = views(rules, proposals, today, date == null ? null : Set.copyOf(goals));
        Map<String, Integer> counts = mapper.statusCounts(today).stream()
            .collect(Collectors.toMap(RuleMapper.StatusCount::status, RuleMapper.StatusCount::count));
        return new RuleListVO(items, items.size(), new RuleStatusCountsVO(
            counts.getOrDefault("ACTIVE", 0), counts.getOrDefault("EXPIRED", 0), counts.getOrDefault("DISABLED", 0)),
            proposals.stream().filter(change -> change.changeType() == PendingChangeType.RULE_CREATE).toList());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public AuditService.Replay<RuleWriteOutcomeVO> create(CreateRuleDTO input, @Nullable String key) {
        long scopeId = 0;
        AuditService.Replay<RuleWriteOutcomeVO> replay = audit.replay(key, CREATE, true, input, scopeId,
            record -> readOutcome(record, true));
        if (replay != null) {
            return replay;
        }
        Scope scope = RuleCoreService.scope(input.goalIds(), input.dateFrom(), input.dateTo());
        Create payload = new Create(input.body(), scope);
        Instant now = clock.instant();
        Prepared<?> prepared = core.prepareCreate(payload, now);
        if (scope.dateFrom() == null) {
            Long supersedes = input.supersedesPendingChangeId() == null ? null
                : parseId(input.supersedesPendingChangeId(), "supersedesPendingChangeId");
            return propose(new Proposal(PendingChangeType.RULE_CREATE, PendingChangeTargetType.RULE, null,
                input.aiNote(), supersedes, CREATE, key, input, scopeId), payload, prepared, now);
        }
        if (input.supersedesPendingChangeId() != null) {
            throw RuleCoreService.invalid("supersedesPendingChangeId", "临时规则直接建立，不能取代待确认变更");
        }
        return apply(CREATE, true, input, key, scopeId, prepared, HttpStatus.CREATED, now);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Receipt<RuleVO> update(long id, UpdateRuleTextDTO input, @Nullable String key, boolean mcp) {
        AuditService.Replay<Receipt<RuleVO>> replay = audit.replay(key, UPDATE, mcp, input, id,
            record -> new Receipt<>(record.operationId(), readRule(record.resourceId(), mcp)));
        if (replay != null) {
            return replay.body();
        }
        Rule rule = core.require(id);
        if (rule.status() == Status.DISABLED) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, "规则已停用，请先恢复");
        }
        FieldEdits fields = new FieldEdits();
        String body = fields.submit("body", rule.body(), input.body());
        fields.requireSubmitted();
        Instant now = clock.instant();
        long operation = audit.operation(UPDATE, mcp, now);
        if (fields.changed()) {
            long version = rule.version() + 1;
            mapper.updateById(new Rule(id, body, rule.dateFrom(), rule.dateTo(), rule.status(), rule.disabledReason(),
                version, rule.createdAt(), now.toEpochMilli()));
            fields.revise(audit, operation, RuleCoreService.TYPE, id, version);
        }
        audit.record(key, UPDATE, mcp, input, id, HttpStatus.OK.value(), RuleCoreService.TYPE, id, operation, now);
        return new Receipt<>(operation, readRule(id, mcp));
    }

    @Override
    @Transactional(readOnly = true)
    public RuleScopePreviewVO previewScope(long id, RuleScopeDraftDTO input) {
        core.checkVersion(core.require(id), input.baseVersion());
        Scope scope = RuleCoreService.scope(input.goalIds(), input.dateFrom(), input.dateTo());
        return scopeReferences(() -> core.prepareScope(id, scope, clock.instant())).preview().ruleScopeChange();
    }

    @Override
    @Transactional(readOnly = true)
    public RuleStatusPreviewVO previewDisable(long id, long version) {
        core.checkVersion(core.require(id), version);
        return core.prepareDisable(id, clock.instant()).preview().ruleDisable();
    }

    @Override
    @Transactional(readOnly = true)
    public RuleStatusPreviewVO previewEnable(long id, EnableRuleDraftDTO input) {
        core.checkVersion(core.require(id), input.baseVersion());
        Enable payload = new Enable(RuleCoreService.parseIds(input.goalIds()));
        return scopeReferences(() -> core.prepareEnable(id, payload, clock.instant())).preview().ruleEnable();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public AuditService.Replay<RuleWriteOutcomeVO> scope(long id, ChangeRuleScopeDTO input, @Nullable String key,
        boolean mcp) {
        return major(new Major(id, input.baseVersion(), "changeRuleScope", PendingChangeType.RULE_SCOPE_CHANGE,
            input, key, mcp, input.previewBasis(), input.aiNote(), input.supersedesPendingChangeId()),
            () -> RuleCoreService.scope(input.goalIds(), input.dateFrom(), input.dateTo()), core::prepareScope);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public AuditService.Replay<RuleWriteOutcomeVO> disable(long id, RuleMajorActionDTO input, @Nullable String key,
        boolean mcp) {
        return major(new Major(id, input.baseVersion(), "disableRule", PendingChangeType.RULE_DISABLE,
            input, key, mcp, input.previewBasis(), input.aiNote(), input.supersedesPendingChangeId()),
            Disable::new, (target, payload, now) -> core.prepareDisable(target, now));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public AuditService.Replay<RuleWriteOutcomeVO> enable(long id, EnableRuleDTO input, @Nullable String key,
        boolean mcp) {
        return major(new Major(id, input.baseVersion(), "enableRule", PendingChangeType.RULE_ENABLE,
            input, key, mcp, input.previewBasis(), input.aiNote(), input.supersedesPendingChangeId()),
            () -> new Enable(RuleCoreService.parseIds(input.goalIds())), core::prepareEnable);
    }

    private <T extends Record> AuditService.Replay<RuleWriteOutcomeVO> major(Major action, Supplier<T> request,
        Preparation<T> preparation) {
        String basis = channelBasis(action);
        AuditService.Replay<RuleWriteOutcomeVO> replay = audit.replay(action.key(), action.operation(), action.mcp(),
            action.input(), action.id(), record -> readOutcome(record, action.mcp()));
        if (replay != null) {
            return replay;
        }
        core.checkVersion(core.require(action.id()), action.version());
        T payload = request.get();
        Instant now = clock.instant();
        Prepared<?> prepared = scopeReferences(() -> preparation.prepare(action.id(), payload, now));
        if (action.mcp()) {
            Long replace =
                present(action.supersedes()) ? parseId(action.supersedes().get(), "supersedesPendingChangeId")
                    : null;
            String note = present(action.note()) ? action.note().get() : null;
            return propose(new Proposal(action.type(), PendingChangeTargetType.RULE, action.id(), note, replace,
                action.operation(), action.key(), action.input(), action.id()), payload, prepared, now);
        }
        if (!prepared.preview().previewBasis().equals(basis)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.PREVIEW_OUTDATED, "规则预览已过期，请重新预览");
        }
        return apply(action.operation(), false, action.input(), action.key(), action.id(), prepared, HttpStatus.OK,
            now);
    }

    private static <T> T scopeReferences(Supplier<T> prepare) {
        try {
            return prepare.get();
        } catch (BusinessException error) {
            if (error.problem().getCode() == ProblemCode.REFERENCE_INVALID) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.RULE_SCOPE_INVALID,
                    error.getMessage());
            }
            throw error;
        }
    }

    private static String channelBasis(Major action) {
        if (action.mcp()) {
            if (present(action.basis())) {
                throw RuleCoreService.invalid("previewBasis", "MCP 提议不能提交 Web 预览依据");
            }
            if (present(action.note()) && action.note().get() == null) {
                throw RuleCoreService.invalid("aiNote", "AI 说明不能是 null");
            }
            if (present(action.supersedes()) && action.supersedes().get() == null) {
                throw RuleCoreService.invalid("supersedesPendingChangeId", "取代标识不能是 null");
            }
            return null;
        }
        if (present(action.note())) {
            throw RuleCoreService.invalid("aiNote", "Web 不能提交 AI 说明");
        }
        if (present(action.supersedes())) {
            throw RuleCoreService.invalid("supersedesPendingChangeId", "Web 不能取代待确认变更");
        }
        if (!present(action.basis()) || action.basis().get() == null) {
            throw RuleCoreService.invalid("previewBasis", "必须先预览规则改动");
        }
        return action.basis().get();
    }

    private static boolean present(JsonNullable<?> value) {
        return value != null && value.isPresent();
    }

    private AuditService.Replay<RuleWriteOutcomeVO> propose(Proposal proposal, Record payload, Prepared<?> prepared,
        Instant now) {
        return new AuditService.Replay<>(HttpStatus.ACCEPTED.value(),
            RuleWriteOutcomeVO.proposed(pending.propose(proposal, payload, prepared, now)));
    }

    private AuditService.Replay<RuleWriteOutcomeVO> apply(String name, boolean mcp, Record input, @Nullable String key,
        long scope,
        Prepared<?> prepared, HttpStatus status, Instant now) {
        long operation = audit.operation(name, mcp, now);
        long id = prepared.execution().apply(operation);
        audit.record(key, name, mcp, input, scope, status.value(), RuleCoreService.TYPE, id, operation, now);
        return new AuditService.Replay<>(status.value(), RuleWriteOutcomeVO.applied(readRule(id, mcp)));
    }

    private RuleWriteOutcomeVO readOutcome(AuditService.ReplayRecord saved, boolean mcp) {
        if (RuleCoreService.TYPE.equals(saved.resourceType())) {
            return RuleWriteOutcomeVO.applied(readRule(saved.resourceId(), mcp));
        }
        return RuleWriteOutcomeVO.proposed(pending.get(saved.resourceId(), mcp));
    }

    private RuleVO readRule(long id, boolean mcp) {
        return views(List.of(core.require(id)), pending.forRules(mcp), days.today(), null).getFirst();
    }

    private List<RuleVO> views(List<Rule> rules, List<PendingChangeVO> proposals, LocalDate today,
        Set<Long> planningGoals) {
        if (rules.isEmpty()) {
            return List.of();
        }
        String ids = json.writeValueAsString(rules.stream().map(Rule::id).toList());
        Map<Long, List<ReferencedGoal>> goals = mapper.scopeGoals(ids).stream().collect(
            Collectors.groupingBy(RuleMapper.RuleGoal::ruleId,
                Collectors.mapping(
                    goal -> new ReferencedGoal(goal.goalId(), goal.name(), goal.status(), goal.version()),
                    Collectors.toList())));
        List<Rule> included = planningGoals == null ? rules : rules.stream().filter(rule -> {
            List<ReferencedGoal> scope = goals.getOrDefault(rule.id(), List.of());
            if (scope.isEmpty()) {
                return true;
            }
            return scope.stream().filter(item -> item.status() != Goal.Status.CANCELLED)
                .anyMatch(item -> planningGoals.isEmpty() || planningGoals.contains(item.goalId()));
        }).toList();
        if (included.isEmpty()) {
            return List.of();
        }
        Map<Long, Provenance> provenance = mapper.provenance(json.writeValueAsString(included.stream()
            .map(Rule::id).toList())).stream().collect(Collectors.toMap(Provenance::ruleId, Function.identity()));
        Set<Long> operations = provenance.values().stream()
            .flatMap(item -> Stream.of(item.operationId(), item.disabledOperationId())).filter(Objects::nonNull)
            .collect(Collectors.toSet());
        Map<Long, LastChange> sources = audit.sources(operations);
        Set<Long> fromProposal = operations.isEmpty() ? Set.of()
            : Set.copyOf(pendingRows.appliedOperations(json.writeValueAsString(operations)));
        Map<String, List<PendingChangeVO>> byRule = proposals.stream()
            .filter(change -> change.target().id() != null)
            .collect(Collectors.groupingBy(change -> change.target().id()));
        return included.stream().map(rule -> {
            String id = Long.toString(rule.id());
            Provenance source = provenance.get(rule.id());
            return view(rule, today, goals.getOrDefault(rule.id(), List.of()), source, sources,
                source != null && fromProposal.contains(source.operationId()), byRule.getOrDefault(id, List.of()));
        }).toList();
    }

    private static RuleVO view(Rule rule, LocalDate today, List<ReferencedGoal> goals, Provenance source,
        Map<Long, LastChange> sources, boolean fromProposal, List<PendingChangeVO> proposals) {
        boolean disabled = rule.status() == Status.DISABLED;
        boolean expired = rule.dateTo() != null && rule.dateTo().isBefore(today);
        DisplayStatus display =
            disabled ? DisplayStatus.DISABLED : expired ? DisplayStatus.EXPIRED : DisplayStatus.ACTIVE;
        List<Action> allowed = disabled ? List.of(Action.ENABLE) : List.of(Action.UPDATE_TEXT, Action.CHANGE_SCOPE,
            Action.DISABLE);
        List<RuleBlockedActionVO> blocked = disabled ? allowedWhileEnabled() : List.of();
        LastChange disabledSource = source == null || source.disabledOperationId() == null ? null
            : sources.get(source.disabledOperationId());
        Instant disabledAt = disabled
            ? (disabledSource == null ? Instant.ofEpochMilli(rule.updatedAt()) : disabledSource.changedAt().toInstant())
            : null;
        LastChange change = source == null ? new LastChange(
            Instant.ofEpochMilli(rule.updatedAt()).atOffset(java.time.ZoneOffset.UTC),
            com.planloom.audit.model.enums.OperationChannel.SYSTEM, null) : sources.get(source.operationId());
        return new RuleVO(Long.toString(rule.id()), rule.version(), rule.body(), rule.status(), display,
            rule.disabledReason(), disabledAt, RuleCoreService.viewScope(rule, goals), change,
            fromProposal, proposals, allowed, blocked);
    }

    private static List<RuleBlockedActionVO> allowedWhileEnabled() {
        return List.of(new RuleBlockedActionVO(Action.UPDATE_TEXT, BlockReason.RULE_DISABLED),
            new RuleBlockedActionVO(Action.CHANGE_SCOPE, BlockReason.RULE_DISABLED),
            new RuleBlockedActionVO(Action.DISABLE, BlockReason.RULE_DISABLED));
    }

    private record Major(long id, long version, String operation, PendingChangeType type, Record input,
        @Nullable String key,
        boolean mcp, JsonNullable<String> basis, JsonNullable<String> note, JsonNullable<String> supersedes) {
    }

    @FunctionalInterface
    private interface Preparation<T> {
        /**
         * 根据已提交参数计算变更影响。
         *
         * @param id 规则标识
         * @param payload 已验证的提交参数
         * @param now 本次操作时刻
         * @return 预览和执行方案
         */
        Prepared<?> prepare(long id, T payload, Instant now);
    }
}
