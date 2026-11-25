package com.planloom.pendingchange.service.impl;

import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.pendingchange.service.PendingChangeExecutor;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.vo.PhaseSwitchPreviewVO.ProposalVO;
import com.planloom.goal.service.OutcomeEvidenceReadService;
import com.planloom.goal.service.OutcomeEvidenceReadService.Check;
import com.planloom.pendingchange.mapper.PendingChangeMapper;
import com.planloom.pendingchange.mapper.PendingChangeMapper.Counts;
import com.planloom.pendingchange.mapper.PendingChangeMapper.Filter;
import com.planloom.pendingchange.service.PendingChangeObservations;
import com.planloom.pendingchange.service.PendingChangeObservations.Observation;
import com.planloom.pendingchange.model.dto.RejectPendingChangeDTO;
import com.planloom.pendingchange.model.entity.PendingChange;
import com.planloom.pendingchange.model.enums.PendingChangeAction;
import com.planloom.pendingchange.model.enums.PendingChangeBlockReason;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.model.vo.PendingChangeBlockedActionVO;
import com.planloom.pendingchange.model.vo.PendingChangePageVO;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import com.planloom.pendingchange.model.vo.PendingChangeTargetVO;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.pendingchange.service.PendingChangeExecutor.Prepared;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * 在同一 SQLite 事务内保存待确认变更、执行结果以及审计与幂等记录。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class PendingChangeServiceImpl implements PendingChangeService {
    private static final String RESOURCE = "PENDING_CHANGE";
    private final PendingChangeMapper mapper;
    private final PendingChangeObservations observations;
    private final AuditService audit;
    private final IdentifierGenerator ids;
    private final ObjectMapper json;
    private final Clock clock;
    private final OutcomeEvidenceReadService evidence;
    private final List<PendingChangeExecutor<?, ?>> executors;

    /**
     * 保存业务模块已计算的提议，必要时原子取代当前提议。调用方负责请求幂等、基础版本与业务校验。
     *
     * @param proposal 新提议的主目标与提交信息
     * @param payload 已验证的类型化业务参数
     * @param prepared 同事务中计算的原始依据
     * @param now 本次操作时刻
     * @return 新建待确认变更
     * @throws BusinessException 主目标已有待确认变更且未指定正确的取代标识
     */
    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public PendingChangeVO propose(Proposal proposal, Record payload, Prepared<?> prepared, Instant now) {
        Long targetId = proposal.targetId();
        PendingChange current = targetId == null ? null : mapper.pending(proposal.targetType(), targetId);
        if (targetId == null && proposal.supersedesId() != null) {
            current = mapper.find(proposal.supersedesId());
            if (current == null || !matchesNewProposal(current, proposal)) {
                throw resolved();
            }
        }
        if (current != null && !Objects.equals(current.id(), proposal.supersedesId())) {
            String existingId = Long.toString(current.id());
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.PENDING_CHANGE_EXISTS, "已有待确认变更",
                problem -> problem.setExistingPendingChangeId(existingId));
        }
        if (current == null && proposal.supersedesId() != null) {
            throw resolved();
        }
        long operation = audit.operation(proposal.operationName(), true, now);
        if (current != null) {
            resolve(current, PendingChangeStatus.SUPERSEDED, null, current.targetId(), operation, now);
        }
        long id = ids.nextId(RESOURCE).longValue();
        PendingChangePreviewVO stored = store(executor(proposal.type()), prepared.preview());
        PendingChange change = new PendingChange(id, proposal.targetType(), targetId, proposal.type(),
            json.writeValueAsString(payload), json.writeValueAsString(stored),
            json.writeValueAsString(prepared.boundVersions()), proposal.aiNote(), PendingChangeStatus.PENDING,
            null, null, current == null ? null : current.id(), operation, null, null, now.toEpochMilli());
        mapper.insert(change);
        audit.record(proposal.key(), proposal.operationName(), true, proposal.request(), proposal.scope(),
            HttpStatus.ACCEPTED.value(), RESOURCE, id, operation, now);
        return view(change, display(executor(proposal.type()), stored), false, prepared.blockReason(), true,
            context(List.of(change)));
    }

    private static boolean matchesNewProposal(PendingChange current, Proposal proposal) {
        boolean sameType = current.targetType() == proposal.targetType() && current.changeType() == proposal.type();
        boolean stillPending = current.targetId() == null && current.status() == PendingChangeStatus.PENDING;
        return sameType && stillPending;
    }

    /**
     * 回读一条提议。
     *
     * @param id 提议标识
     * @param mcp 是否为 MCP 读取
     * @return 待确认变更及当前可执行动作
     */
    @Override
    @Transactional(readOnly = true)
    public PendingChangeVO get(long id, boolean mcp) {
        return view(require(id, false), mcp);
    }

    /**
     * 读取目标详情页中的待确认变更。
     *
     * @param goalId 所属目标
     * @param mcp 是否为 MCP 读取
     * @return 目标及里程碑的全部待确认变更
     */
    @Override
    @Transactional(readOnly = true)
    public List<PendingChangeVO> forGoal(long goalId, boolean mcp) {
        return views(mapper.forGoal(goalId, observations.milestoneScope(goalId)), mcp);
    }

    /**
     * @param taskId 任务标识
     * @param mcp 是否为 MCP 读取
     * @return 任务的待确认提议
     */
    @Override
    @Transactional(readOnly = true)
    public List<PendingChangeVO> forTask(long taskId, boolean mcp) {
        PendingChange change = mapper.pending(PendingChangeTargetType.TASK, taskId);
        return change == null ? List.of() : List.of(view(change, mcp));
    }

    /**
     * 读取审核列表，游标只限制当前页，不影响总数。
     *
     * @param filter 组合过滤条件
     * @param before 游标
     * @param limit 每页条目数
     * @param mcp 是否为 MCP 读取
     * @return 结果页
     * @throws BusinessException 游标无效
     */
    @Override
    @Transactional(readOnly = true)
    public PendingChangePageVO list(Filter filter, String before, int limit, boolean mcp) {
        Cursor cursor = before == null ? new Cursor(null, null) : Cursor.parse(before);
        String scope = filter.goalId() == null ? null : observations.milestoneScope(filter.goalId());
        List<PendingChange> rows = mapper.page(filter, scope, cursor.time(), cursor.id(), limit + 1);
        List<PendingChange> page = rows.subList(0, Math.min(rows.size(), limit));
        String next = rows.size() > limit ? Cursor.encode(page.getLast()) : null;
        return new PendingChangePageVO(views(page, mcp), mapper.total(filter, scope), next);
    }

    /** @return 规则及新规则的待确认提议 */
    @Override
    @Transactional(readOnly = true)
    public List<PendingChangeVO> forRules(boolean mcp) {
        return views(mapper.forRules(), mcp);
    }

    /** @return 按主目标分类统计的待确认数量 */
    @Override
    @Transactional(readOnly = true)
    public Counts counts() {
        return mapper.counts();
    }

    /**
     * 执行确认、拒绝或重新校验，响应直接反映提交后的状态。
     *
     * @param id 提议标识
     * @param action 用户选择的审核动作
     * @param input 拒绝理由，其他动作不带请求体
     * @param key 幂等键
     * @return 审核操作结果
     * @throws BusinessException 提议不存在、已结束或暂不可执行
     */
    @Override
    @Transactional(rollbackFor = Exception.class)
    public PendingChangeVO review(long id, PendingChangeAction action, RejectPendingChangeDTO input, String key) {
        String operationName = switch (action) {
            case CONFIRM -> "confirmPendingChange";
            case REJECT -> "rejectPendingChange";
            case REVALIDATE -> "revalidatePendingChange";
        };
        Instant now = clock.instant();
        AuditService.Replay<PendingChangeVO> replay = audit.replay(key, operationName, false, input, id,
            record -> view(require(record.resourceId(), true), false));
        if (replay != null) {
            return replay.body();
        }
        PendingChange change = require(id, true);
        if (change.status() != PendingChangeStatus.PENDING) {
            throw resolved();
        }

        PendingChangeStatus status;
        String reason = null;
        PendingChangeExecutor<?, ?> executor = executor(change.changeType());
        PendingChangePreviewVO preview = json.readValue(change.preview(), executor.previewType());
        Prepared<?> prepared = null;
        if (action == PendingChangeAction.REJECT) {
            status = PendingChangeStatus.REJECTED;
            reason = input.reason();
        } else {
            Assessment assessment = assess(change, executor, preview, now);
            prepared = assessment.prepared();
            reason = assessment.invalidReason();
            if (reason != null) {
                status = PendingChangeStatus.INVALIDATED;
            } else if (action == PendingChangeAction.REVALIDATE) {
                status = PendingChangeStatus.PENDING;
            } else {
                if (prepared.blocker() != null) {
                    throw prepared.blocker();
                }
                status = PendingChangeStatus.APPLIED;
            }
        }

        long operation = audit.operation(status == PendingChangeStatus.APPLIED
            ? appliedOperation(change.changeType()) : operationName, false, now);
        Long targetId = change.targetId();
        if (status == PendingChangeStatus.APPLIED) {
            targetId = prepared.execution().apply(operation);
        }
        if (status != PendingChangeStatus.PENDING) {
            resolve(change, status, reason, targetId, operation, now);
            change = require(id, true);
        }
        audit.record(key, operationName, false, input, id, HttpStatus.OK.value(), RESOURCE, id, operation, now);
        PendingChangeBlockReason block = prepared == null ? null : prepared.blockReason();
        return view(change, display(executor, preview), false, block, false, context(List.of(change)));
    }

    private PendingChange require(long id, boolean write) {
        PendingChange change = mapper.find(id);
        if (change == null) {
            if (write && audit.deleted(RESOURCE, id)) {
                throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "该提议已永久删除");
            }
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到待确认变更");
        }
        return change;
    }

    private void resolve(PendingChange change, PendingChangeStatus status, String reason, Long targetId,
        long operation, Instant now) {
        if (mapper.resolve(change.id(), status, reason, targetId, operation, now.toEpochMilli()) != 1) {
            throw resolved();
        }
    }

    private PendingChangeExecutor<?, ?> executor(PendingChangeType type) {
        return executors.stream().filter(candidate -> candidate.type() == type).findFirst().orElseThrow();
    }

    private PendingChangeVO view(PendingChange change, boolean mcp) {
        return views(List.of(change), mcp).getFirst();
    }

    private List<PendingChangeVO> views(List<PendingChange> changes, boolean mcp) {
        Context context = context(changes);
        Map<Long, PendingChangePreviewVO> previews = HashMap.newHashMap(changes.size());
        changes.stream().collect(Collectors.groupingBy(PendingChange::changeType))
            .forEach((type, group) -> project(executor(type), group, previews));
        List<Long> phases = changes.stream().filter(change -> change.status() == PendingChangeStatus.PENDING
            && change.changeType() == PendingChangeType.PHASE_SWITCH)
            .flatMap(change -> completingPhases((ProposalVO)previews.get(change.id())).stream()).distinct().toList();
        Map<Long, List<Check>> checks = evidence.forPhases(phases);
        return changes.stream().map(change -> {
            PendingChangePreviewVO preview = previews.get(change.id());
            Observation current = context.objects().get(change.id());
            PendingChangeBlockReason block = phaseSwitchBlock(change, current, preview, checks);
            return view(change, preview, current.stale(), block, mcp, context);
        }).toList();
    }

    private static PendingChangeBlockReason phaseSwitchBlock(PendingChange change, Observation current,
        PendingChangePreviewVO preview, Map<Long, List<Check>> checks) {
        if (change.changeType() != PendingChangeType.PHASE_SWITCH || change.status() != PendingChangeStatus.PENDING) {
            return null;
        }
        if (!Goal.Status.ACTIVE.name().equals(current.goalStatus())) {
            return PendingChangeBlockReason.GOAL_NOT_ACTIVE;
        }
        return completingPhases((ProposalVO)preview).stream()
            .flatMap(id -> checks.getOrDefault(id, List.of()).stream()).anyMatch(item -> !item.valid())
                ? PendingChangeBlockReason.EVIDENCE_MISSING : null;
    }

    private static List<Long> completingPhases(ProposalVO preview) {
        return preview.phaseSwitch().complete().stream().map(item -> Long.valueOf(item.phase().id())).toList();
    }

    private static <V extends PendingChangePreviewVO> V store(PendingChangeExecutor<?, V> executor,
        PendingChangePreviewVO preview) {
        return executor.store(executor.previewType().cast(preview));
    }

    private Context context(List<PendingChange> changes) {
        if (changes.isEmpty()) {
            return new Context(Map.of(), Map.of());
        }
        Set<Long> operationIds = changes.stream()
            .flatMap(change -> Stream.of(change.proposedOperationId(), change.resolvedOperationId()))
            .filter(Objects::nonNull).collect(Collectors.toSet());
        return new Context(observations.read(changes), audit.sources(operationIds));
    }

    private <P, V extends PendingChangePreviewVO> Assessment assess(PendingChange change,
        PendingChangeExecutor<P, V> executor,
        PendingChangePreviewVO original, Instant now) {
        P payload = json.readValue(change.payload(), executor.payloadType());
        V stored = executor.previewType().cast(original);
        try {
            Prepared<V> prepared = executor.prepareForReview(change.targetId(), payload, now, change.id(), stored);
            boolean changed = !stored.previewBasis().equals(prepared.preview().previewBasis())
                || !change.boundVersions().equals(json.writeValueAsString(prepared.boundVersions()));
            return new Assessment(prepared,
                changed ? executor.invalidReason(stored, prepared.preview()) : null);
        } catch (BusinessException error) {
            return switch (error.problem().getCode()) {
                case NOT_FOUND, RESOURCE_DELETED, REFERENCE_INVALID, GOAL_STATUS_CONFLICT, INVALID_STATUS_TRANSITION,
                    GRAPH_INVALID, FIELD_LOCKED -> new Assessment(null, error.getMessage());
                default -> throw error;
            };
        }
    }

    private PendingChangeVO view(PendingChange change, PendingChangePreviewVO preview, boolean stale,
        PendingChangeBlockReason block, boolean mcp, Context context) {
        Observation target = context.objects().get(change.id());
        String targetId = id(change.targetId());
        String goalId = id(target.goalId());
        String webPath = switch (change.targetType()) {
            case GOAL, MILESTONE -> goalId == null ? "/goals" : "/goals/" + goalId;
            case TASK -> "/tasks/" + targetId;
            case RULE -> "/rules";
        };
        List<PendingChangeAction> actions = List.of();
        List<PendingChangeBlockedActionVO> blocked = List.of();
        if (!mcp && change.status() == PendingChangeStatus.PENDING) {
            actions = block == null || stale ? List.of(PendingChangeAction.CONFIRM, PendingChangeAction.REJECT,
                PendingChangeAction.REVALIDATE) : List.of(PendingChangeAction.REJECT, PendingChangeAction.REVALIDATE);
            if (block != null && !stale) {
                blocked = List.of(new PendingChangeBlockedActionVO(PendingChangeAction.CONFIRM, block));
            }
        }
        LastChange resolvedBy =
            change.resolvedOperationId() == null ? null : context.operations().get(change.resolvedOperationId());
        return new PendingChangeVO(Long.toString(change.id()), change.changeType(), change.status(),
            new PendingChangeTargetVO(change.targetType(), targetId, target.name(), target.deleted()), goalId,
            context.operations().get(change.proposedOperationId()), change.aiNote(), stale, change.invalidReason(),
            change.rejectReason(), change.resolvedAt() == null ? null : Instant.ofEpochMilli(change.resolvedAt()),
            resolvedBy, id(target.supersededById()), id(change.supersedesId()), webPath, actions, blocked,
            preview);
    }

    private static <P, V extends PendingChangePreviewVO> V display(PendingChangeExecutor<P, V> executor,
        PendingChangePreviewVO stored) {
        return executor.displayAll(List.of(executor.previewType().cast(stored))).getFirst();
    }

    private <P, V extends PendingChangePreviewVO> void project(PendingChangeExecutor<P, V> executor,
        List<PendingChange> changes, Map<Long, PendingChangePreviewVO> output) {
        List<V> stored = changes.stream()
            .map(change -> json.readValue(change.preview(), executor.previewType())).toList();
        List<V> displayed = executor.displayAll(stored);
        for (int index = 0; index < changes.size(); index++) {
            output.put(changes.get(index).id(), displayed.get(index));
        }
    }

    private static String appliedOperation(PendingChangeType type) {
        return switch (type) {
            case ROUTE_CHANGE -> "changeGoalRoute";
            case PHASE_SWITCH -> "switchPhase";
            case MILESTONE_POSTPONE -> "updateMilestone";
            case GOAL_PAUSE -> "pauseGoal";
            case GOAL_RESUME -> "resumeGoal";
            case GOAL_CANCEL -> "cancelGoal";
            case MILESTONE_PAUSE -> "pauseMilestone";
            case MILESTONE_RESUME -> "resumeMilestone";
            case MILESTONE_CANCEL -> "cancelMilestone";
            case TASK_ATTRIBUTION_CORRECTION -> "correctTaskAttributionHistory";
            case RULE_CREATE -> "createRule";
            case RULE_SCOPE_CHANGE -> "changeRuleScope";
            case RULE_ENABLE -> "enableRule";
            case RULE_DISABLE -> "disableRule";
        };
    }

    private static String id(Long value) {
        return value == null ? null : value.toString();
    }

    private static BusinessException resolved() {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.PENDING_CHANGE_RESOLVED, "待确认变更已结束");
    }

    private record Context(Map<Long, Observation> objects, Map<Long, LastChange> operations) {
    }

    private record Assessment(Prepared<?> prepared, String invalidReason) {
    }

    private record Cursor(Long time, Long id) {
        private static final int FIELD_COUNT = 2;

        private static Cursor parse(String encoded) {
            try {
                String value = new String(Base64.getUrlDecoder().decode(encoded), StandardCharsets.UTF_8);
                String[] parts = value.split(":", -1);
                if (parts.length == FIELD_COUNT) {
                    return new Cursor(Long.parseLong(parts[0]), Long.parseLong(parts[1]));
                }
            } catch (IllegalArgumentException ignored) {
                // 处理损坏的游标，与未知分页位置区分。
            }
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "分页游标无效");
        }

        private static String encode(PendingChange change) {
            String value = change.createdAt() + ":" + change.id();
            return Base64.getUrlEncoder().withoutPadding().encodeToString(value.getBytes(StandardCharsets.UTF_8));
        }
    }
}
