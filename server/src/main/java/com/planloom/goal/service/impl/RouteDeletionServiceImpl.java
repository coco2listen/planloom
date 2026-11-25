package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.DeletionBlockerVO.Kind;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.mapper.OutcomeEvidenceMapper;
import com.planloom.goal.mapper.RouteDeletionMapper;
import com.planloom.goal.mapper.RouteDeletionMapper.Condition;
import com.planloom.goal.mapper.RouteDeletionMapper.History;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeEvidence;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.entity.RouteRevision;
import com.planloom.goal.model.vo.MilestoneDeletionPreviewVO;
import com.planloom.goal.model.vo.PhaseDeletionPreviewVO;
import com.planloom.goal.model.vo.PhaseDeletionPreviewVO.RemovedPrecedenceVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.RouteDeletionService;
import com.planloom.goal.service.RouteDeletionEligibility;
import com.planloom.goal.service.RouteDeletionResidue;
import com.planloom.goal.model.vo.ResidualNoticeVO;
import com.planloom.pendingchange.service.PendingChangeDeletionService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.mapper.TaskGoalLinkMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.model.entity.Task;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.goal.service.GoalChangeSupport.ref;

/**
 * 在同一事务中核对删除影响、清理路线结构和记录无内容删除历史。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class RouteDeletionServiceImpl implements RouteDeletionService {
    private static final String DELETE_PHASE = "deletePhase";
    private static final String DELETE_MILESTONE = "deleteMilestone";
    private final GoalMapper goals;
    private final PhaseMapper phaseRows;
    private final RouteDeletionMapper deleting;
    private final OutcomeEvidenceMapper evidence;
    private final TaskGoalLinkMapper taskLinks;
    private final TaskMapper tasks;
    private final DecisionService decisions;
    private final PendingChangeDeletionService pending;
    private final RouteDeletionResidue residue;
    private final BusinessDayService days;
    private final GoalChangeSupport support;
    private final AuditService audit;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public PhaseDeletionPreviewVO previewPhase(long id) {
        Impact impact = inspect(phase(id));
        return new PhaseDeletionPreviewVO(impact.basis(), impact.blockers().isEmpty(), impact.blockers(),
            impact.conditions().size(), impact.precedences(), impact.notice());
    }

    @Override
    @Transactional(readOnly = true)
    public MilestoneDeletionPreviewVO previewMilestone(long id) {
        Impact impact = inspect(milestone(id));
        return new MilestoneDeletionPreviewVO(impact.basis(), impact.blockers().isEmpty(), impact.blockers(),
            impact.conditions().size(), impact.notice());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deletePhase(long id, PreviewedActionDTO input, String key) {
        if (audit.replay(key, DELETE_PHASE, false, input, id, ignored -> null) == null) {
            execute(phase(id), input, key);
        }
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteMilestone(long id, PreviewedActionDTO input, String key) {
        if (audit.replay(key, DELETE_MILESTONE, false, input, id, ignored -> null) == null) {
            execute(milestone(id), input, key);
        }
    }

    private void execute(Target target, PreviewedActionDTO input, String key) {
        if (target.version() != input.baseVersion()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "对象版本已更新",
                problem -> problem.setVersionConflict(
                    new VersionConflict(target.version(), VersionConflict.OperationEnum.DELETE, List.of())));
        }
        Impact impact = inspect(target);
        if (!impact.basis().equals(input.previewBasis())) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.PREVIEW_OUTDATED, "删除影响已变化，请重新预览");
        }
        if (!impact.blockers().isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "引用或业务历史阻止永久删除",
                problem -> problem.setDeletionBlockers(impact.blockers()));
        }

        Instant now = clock.instant();
        long operation = audit.operation(target.operation(), false, now);
        decisions.unlinkDeletedTarget(target.linkType(), target.id(), operation, now);
        pending.removeTerminal(impact.terminal(), operation, now);
        List<Long> conditions = impact.conditions().stream().map(Condition::id).toList();
        if (!conditions.isEmpty()) {
            deleting.deleteConditions(conditions.toString());
            conditions.forEach(id -> audit.recordDeletion(operation, "OUTCOME_CONDITION", id, null, now));
        }
        if (target.phase()) {
            removePhase(target, operation, now);
        } else {
            deleting.deleteMilestone(target.id());
        }
        audit.recordDeletion(operation, target.type().name(), target.id(), target.goalId(), now);
        audit.record(key, target.operation(), false, input, target.id(), HttpStatus.OK.value(),
            target.type().name(), target.id(), operation, now);
    }

    private void removePhase(Target target, long operation, Instant now) {
        Goal goal = goals.selectById(target.goalId());
        List<Phase> beforePhases = goals.phases(goal.id());
        List<PhasePrecedence> beforeEdges = goals.precedences(goal.id());
        beforeEdges.stream().filter(edge -> incident(edge, target.id())).forEach(goals::deletePrecedence);
        deleting.deletePhase(target.id());
        long version = goal.version() + 1;
        goals.updateRouteVersion(goal.id(), version, now.toEpochMilli());
        audit.revision(operation, "GOAL", goal.id(), version, "route",
            RouteRevision.of(beforePhases, beforeEdges),
            RouteRevision.of(goals.phases(goal.id()), goals.precedences(goal.id())));
    }

    private Impact inspect(Target target) {
        support.requireGoal(target.goalId());
        List<Condition> conditions = deleting.conditions(target.id(), target.phase());
        List<OutcomeEvidence> proofs = evidence(conditions);
        List<DeletionBlockerVO> blockers = new ArrayList<>();
        List<RemovedPrecedenceVO> edges = target.phase() ? precedences(target) : List.of();
        addReferences(blockers, Kind.TASK_ATTRIBUTIONS, tasks(target));
        if (!proofs.isEmpty()) {
            Map<Long, Condition> byId =
                conditions.stream().collect(Collectors.toMap(Condition::id, Function.identity()));
            blockers.add(new DeletionBlockerVO(Kind.OUTCOME_EVIDENCE, proofs.size(), null, List.of(), proofs.stream()
                .map(row -> byId.get(row.outcomeConditionId())).distinct()
                .map(condition -> ref(RefTargetType.OUTCOME_CONDITION, condition.id(), condition.content())).toList()));
        }
        List<History> history = deleting.acceptance(target.type(), target.id());
        if (!history.isEmpty() || target.accepted()) {
            blockers.add(new DeletionBlockerVO(target.phase() ? Kind.PHASE_SWITCH_HISTORY : Kind.ACHIEVEMENT_HISTORY,
                Math.max(1, history.size()), null, history.stream()
                    .map(row -> days.currentDate(Instant.ofEpochMilli(row.occurredAt()))).distinct().toList(),
                List.of()));
        }
        if (target.phase()) {
            addReferences(blockers, Kind.DEPENDENCY_REFERENCES, goals.milestones(target.goalId()).stream()
                .filter(row -> Long.valueOf(target.id()).equals(row.phaseId()))
                .map(row -> ref(RefTargetType.MILESTONE, row.id(), row.name())).toList());
        } else {
            addReferences(blockers, Kind.EXIT_CONDITION_REFERENCES, deleting.exitReferences(target.id()).stream()
                .map(row -> ref(RefTargetType.OUTCOME_CONDITION, row.id(), row.content())).toList());
        }
        List<Long> proposals = pending.references(target.type().name(), target.id());
        if (!proposals.isEmpty()) {
            blockers.add(new DeletionBlockerVO(Kind.PENDING_CHANGES, proposals.size(), null, List.of(), List.of()));
        }
        List<Long> terminal = pending.terminal(target.type().name(), target.id());
        RouteDeletionResidue.Matches mentions = residue.find(target.type(), target.id(), target.name(),
            conditions.stream().map(Condition::id).toList(), terminal);
        String basis = audit.previewBasis(target.operation(), List.of(target.id(), target.version(), conditions,
            proofs.stream().map(OutcomeEvidence::id).toList(), history, blockers, edges, proposals, terminal,
            decisions.linkedDecisions(target.linkType(), target.id()), mentions.facts()));
        return new Impact(basis, blockers, conditions, terminal, edges, mentions.notice());
    }

    private List<PreviewRefVO> tasks(Target target) {
        List<Long> ids = taskLinks.selectList(Wrappers.<TaskGoalLink>query()
            .eq(target.phase() ? "phase_id" : "milestone_id", target.id()).orderByAsc("task_id"))
            .stream().map(TaskGoalLink::taskId).toList();
        return ids.isEmpty() ? List.of() : tasks.selectByIds(ids).stream()
            .sorted(Comparator.comparingLong(Task::id))
            .map(task -> ref(RefTargetType.TASK, task.id(), task.name())).toList();
    }

    private List<OutcomeEvidence> evidence(List<Condition> conditions) {
        return conditions.isEmpty() ? List.of() : evidence.selectList(Wrappers.<OutcomeEvidence>query()
            .in("outcome_condition_id", conditions.stream().map(Condition::id).toList()).orderByAsc("id"));
    }

    private List<RemovedPrecedenceVO> precedences(Target target) {
        Map<Long, PreviewRefVO> refs = goals.phases(target.goalId()).stream()
            .collect(Collectors.toMap(Phase::id, phase -> ref(RefTargetType.PHASE, phase.id(), phase.name())));
        return goals.precedences(target.goalId()).stream().filter(edge -> incident(edge, target.id()))
            .map(
                edge -> new RemovedPrecedenceVO(refs.get(edge.predecessorPhaseId()), refs.get(edge.successorPhaseId())))
            .toList();
    }

    private static void addReferences(List<DeletionBlockerVO> blockers, Kind kind, List<PreviewRefVO> refs) {
        if (!refs.isEmpty()) {
            blockers.add(new DeletionBlockerVO(kind, refs.size(), null, List.of(), refs));
        }
    }

    private static boolean incident(PhasePrecedence edge, long id) {
        return edge.predecessorPhaseId() == id || edge.successorPhaseId() == id;
    }

    private Target phase(long id) {
        Phase phase = phaseRows.selectById(id);
        if (phase == null || goals.selectActiveById(phase.goalId()) == null) {
            throw audit.deleted("PHASE", id)
                ? new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "该阶段已永久删除")
                : new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到阶段");
        }
        boolean accepted = RouteDeletionEligibility.phaseHasStatusHistory(phase);
        return new Target(RefTargetType.PHASE, id, phase.goalId(), phase.name(), phase.version(), accepted);
    }

    private Target milestone(long id) {
        Milestone milestone = support.existingMilestone(id);
        return new Target(RefTargetType.MILESTONE, id, milestone.goalId(), milestone.name(),
            milestone.version(), milestone.achievedAt() != null);
    }

    private record Target(RefTargetType type, long id, long goalId, String name, long version, boolean accepted) {
        boolean phase() {
            return type == RefTargetType.PHASE;
        }

        String operation() {
            return phase() ? DELETE_PHASE : DELETE_MILESTONE;
        }

        LinkTargetType linkType() {
            return LinkTargetType.valueOf(type.name());
        }
    }

    private record Impact(String basis, List<DeletionBlockerVO> blockers, List<Condition> conditions,
        List<Long> terminal, List<RemovedPrecedenceVO> precedences, ResidualNoticeVO notice) {
    }
}
