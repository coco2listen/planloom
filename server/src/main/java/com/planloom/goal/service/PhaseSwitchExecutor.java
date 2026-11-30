package com.planloom.goal.service;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.vo.PhaseSwitchPreviewVO;
import com.planloom.goal.model.vo.PhaseSwitchPreviewVO.PhaseSwitchConditionVO;
import com.planloom.goal.model.vo.PhaseSwitchPreviewVO.PhaseSwitchItemVO;
import com.planloom.goal.model.vo.PhaseSwitchPreviewVO.ProposalVO;
import com.planloom.goal.service.OutcomeEvidenceReadService.Check;
import com.planloom.pendingchange.model.enums.PendingChangeBlockReason;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.service.PendingChangeExecutor;
import java.time.Instant;
import java.util.List;
import java.util.HashMap;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 按最终批次校验直接前驱并原子完成、启动阶段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class PhaseSwitchExecutor implements PendingChangeExecutor<PhaseSwitchExecutor.Switch, ProposalVO> {
    private final GoalMapper mapper;
    private final RoutePreviewReferences references;
    private final GoalChangeSupport support;
    private final AuditService audit;
    private final OutcomeEvidenceReadService evidence;

    @Override
    public PendingChangeType type() {
        return PendingChangeType.PHASE_SWITCH;
    }

    @Override
    public Class<Switch> payloadType() {
        return Switch.class;
    }

    @Override
    public ProposalVO store(ProposalVO proposal) {
        return references.references(proposal, ProposalVO::mapRefs, true);
    }

    @Override
    public List<ProposalVO> displayAll(List<ProposalVO> proposals) {
        return references.references(proposals, ProposalVO::mapRefs, false);
    }

    @Override
    public Map<Long, PendingChangeBlockReason> displayBlocks(List<PendingDisplay<ProposalVO>> pending) {
        List<Long> phases = pending.stream().flatMap(change -> completingPhases(change.preview()).stream())
            .distinct().toList();
        Map<Long, List<Check>> checks = evidence.forPhases(phases);
        Map<Long, PendingChangeBlockReason> blocks = HashMap.newHashMap(pending.size());
        for (PendingDisplay<ProposalVO> change : pending) {
            boolean active = Goal.Status.ACTIVE.name().equals(change.goalStatus());
            boolean missing = completingPhases(change.preview()).stream()
                .flatMap(id -> checks.getOrDefault(id, List.of()).stream()).anyMatch(item -> !item.valid());
            PendingChangeBlockReason reason = blockReason(active, missing);
            if (reason != null) {
                blocks.put(change.id(), reason);
            }
        }
        return blocks;
    }

    @Override
    public Class<ProposalVO> previewType() {
        return ProposalVO.class;
    }

    @Override
    public Prepared<ProposalVO> prepare(Long targetId, Switch payload, Instant now) {
        Goal goal = support.requireGoal(targetId);
        Map<Long, Phase> phases = mapper.phases(targetId).stream()
            .collect(Collectors.toMap(Phase::id, Function.identity()));
        List<Phase> complete = selected(phases, payload.complete(), Phase.Status.IN_PROGRESS);
        List<Phase> start = selected(phases, payload.start(), Phase.Status.NOT_STARTED);
        List<PhasePrecedence> relevantEdges = mapper.precedences(targetId).stream()
            .filter(edge -> payload.start().contains(edge.successorPhaseId())).toList();
        List<PredecessorFact> predecessors = relevantEdges.stream().map(edge -> {
            Phase predecessor = phases.get(edge.predecessorPhaseId());
            boolean skipped = predecessor.status() == Phase.Status.CANCELLED && predecessor.skipConfirmedAt() != null;
            if (!payload.complete().contains(predecessor.id()) && predecessor.status() != Phase.Status.COMPLETED
                && !skipped) {
                throw GoalChangeSupport.invalidTransition("直接前驱尚未完成或经确认跳过：" + predecessor.name());
            }
            return new PredecessorFact(edge, predecessor.status(), skipped);
        }).toList();

        SortedMap<String, Long> versions = new TreeMap<>();
        versions.put("GOAL:" + targetId, mapper.switchBasisVersion(targetId));
        complete.forEach(phase -> versions.put("PHASE:" + phase.id(), phase.version()));
        start.forEach(phase -> versions.put("PHASE:" + phase.id(), phase.version()));
        Map<Long, List<Check>> checks = evidence.forPhases(payload.complete());
        List<PhaseSwitchItemVO> completion = complete.stream()
            .map(phase -> completion(phase, checks.getOrDefault(phase.id(), List.of()))).toList();
        List<PreviewRefVO> missing = OutcomeEvidenceReadService.missing(complete.stream()
            .flatMap(phase -> checks.getOrDefault(phase.id(), List.of()).stream()).toList());
        String basis = audit.previewBasis(type().name(), List.of(payload, versions, predecessors));
        boolean active = goal.status() == Goal.Status.ACTIVE;
        ProposalVO preview = new ProposalVO(new PhaseSwitchPreviewVO(basis, completion,
            start.stream().map(PhaseSwitchExecutor::ref).toList(), active));

        PendingChangeBlockReason block = blockReason(active, !missing.isEmpty());
        BusinessException error = switch (block) {
            case GOAL_NOT_ACTIVE -> GoalChangeSupport.goalConflict(goal);
            case EVIDENCE_MISSING -> OutcomeEvidenceReadService.incomplete(missing);
            case null -> null;
        };
        return new Prepared<>(preview, versions, block, error, operation -> {
            long time = now.toEpochMilli();
            complete.forEach(phase -> {
                support.setPhaseStatus(phase, Phase.Status.COMPLETED, false, operation, time);
                List<Check> accepted = checks.getOrDefault(phase.id(), List.of());
                if (!accepted.isEmpty()) {
                    audit.revision(operation, "PHASE", phase.id(), phase.version() + 1, "acceptedEvidence",
                        null, accepted.stream().map(Check::accepted).toList());
                }
            });
            start.forEach(phase -> support.setPhaseStatus(phase, Phase.Status.IN_PROGRESS, false, operation, time));
            return targetId;
        });
    }

    private static PendingChangeBlockReason blockReason(boolean active, boolean missing) {
        if (!active) {
            return PendingChangeBlockReason.GOAL_NOT_ACTIVE;
        }
        return missing ? PendingChangeBlockReason.EVIDENCE_MISSING : null;
    }

    private static List<Long> completingPhases(ProposalVO preview) {
        return preview.phaseSwitch().complete().stream().map(item -> Long.valueOf(item.phase().id())).toList();
    }

    private static List<Phase> selected(Map<Long, Phase> phases, List<Long> ids, Phase.Status expected) {
        return ids.stream().map(id -> {
            Phase phase = phases.get(id);
            if (phase == null) {
                throw GoalChangeSupport.invalidReference("阶段不属于当前目标");
            }
            if (phase.status() != expected) {
                throw GoalChangeSupport.invalidTransition("阶段状态已不允许切换：" + phase.name());
            }
            return phase;
        }).toList();
    }

    private static PhaseSwitchItemVO completion(Phase phase, List<Check> checks) {
        List<PhaseSwitchConditionVO> items = checks.stream()
            .map(check -> new PhaseSwitchConditionVO(check.ref(), check.hasEvidence(), check.valid())).toList();
        return new PhaseSwitchItemVO(ref(phase), items, (int)items.stream().filter(item -> !item.valid()).count());
    }

    private static PreviewRefVO ref(Phase phase) {
        return GoalChangeSupport.ref(RefTargetType.PHASE, phase.id(), phase.name());
    }

    /**
     * 保存后的阶段切换参数，阶段组内按标识排序。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Switch(List<Long> complete, List<Long> start) {
    }

    private record PredecessorFact(PhasePrecedence edge, Phase.Status status, boolean skipped) {
    }
}
