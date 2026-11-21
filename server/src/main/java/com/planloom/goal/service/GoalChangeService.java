package com.planloom.goal.service;

import com.planloom.audit.service.AuditService;
import com.planloom.goal.model.dto.ChangeGoalRouteDTO;
import com.planloom.goal.model.dto.SwitchPhaseDTO;
import com.planloom.goal.service.GoalRouteExecutor.Route;
import com.planloom.goal.service.PhaseSwitchExecutor.Switch;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.pendingchange.service.PendingChangeService.Proposal;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 目标重大路线变更和阶段切换的 MCP 提议入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class GoalChangeService {
    private static final String CHANGE_ROUTE = "changeGoalRoute";
    private static final String SWITCH_PHASE = "switchPhase";
    private final GoalChangeSupport support;
    private final GoalRouteExecutor routes;
    private final PhaseSwitchExecutor switches;
    private final PendingChangeService changes;
    private final AuditService audit;
    private final Clock clock;

    /**
     * @param goalId 目标标识
     * @param input 原请求
     * @param key 幂等键
     * @return 已新建的路线提议或幂等回读结果
     */
    @Transactional(rollbackFor = Exception.class)
    public PendingChangeVO route(long goalId, ChangeGoalRouteDTO input, String key) {
        Instant now = clock.instant();
        AuditService.Replay<PendingChangeVO> replay = audit.replay(key, CHANGE_ROUTE, true, input, goalId,
            record -> changes.get(record.resourceId(), true, now));
        if (replay != null) {
            return replay.body();
        }
        GoalChangeSupport.checkVersion(support.requireGoal(goalId), input.baseVersion());
        Route payload = routes.reserve(input.edits());
        Proposal proposal = proposal(PendingChangeType.ROUTE_CHANGE, goalId, input.aiNote(),
            input.supersedesPendingChangeId(), CHANGE_ROUTE, key, input);
        return changes.propose(proposal, payload, routes.prepare(goalId, payload, now), now);
    }

    /**
     * @param goalId 目标标识
     * @param input 原请求
     * @param key 幂等键
     * @return 已新建的阶段切换提议或幂等回读结果
     */
    @Transactional(rollbackFor = Exception.class)
    public PendingChangeVO switchPhase(long goalId, SwitchPhaseDTO input, String key) {
        Instant now = clock.instant();
        AuditService.Replay<PendingChangeVO> replay = audit.replay(key, SWITCH_PHASE, true, input, goalId,
            record -> changes.get(record.resourceId(), true, now));
        if (replay != null) {
            return replay.body();
        }
        GoalChangeSupport.checkVersion(support.requireGoal(goalId), input.baseVersion());
        List<Long> complete = ids(input.completePhaseIds());
        List<Long> start = ids(input.startPhaseIds());
        boolean empty = complete.isEmpty() && start.isEmpty();
        if (empty || complete.stream().anyMatch(start::contains)) {
            throw GoalChangeSupport.invalidReference("阶段切换须包含变化且同一阶段不可同时开始和完成");
        }
        Switch payload = new Switch(complete, start);
        Proposal proposal = proposal(PendingChangeType.PHASE_SWITCH, goalId, input.aiNote(),
            input.supersedesPendingChangeId(), SWITCH_PHASE, key, input);
        return changes.propose(proposal, payload, switches.prepare(goalId, payload, now), now);
    }

    private static List<Long> ids(List<String> values) {
        List<Long> mapped = values.stream().filter(Objects::nonNull).map(GoalChangeSupport::id).sorted().toList();
        if (new HashSet<>(mapped).size() != values.size()) {
            throw GoalChangeSupport.invalidReference("阶段标识不可重复");
        }
        return mapped;
    }

    private static Proposal proposal(PendingChangeType type, long goalId, String aiNote, String supersedes,
        String operationName, String key, Record request) {
        Long supersedesId = supersedes == null ? null : GoalChangeSupport.id(supersedes);
        return new Proposal(type, PendingChangeTargetType.GOAL, goalId, aiNote, supersedesId, operationName, key,
            request, goalId);
    }
}
