package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.DeletionBlockerVO.DraftTaskDeletionReferenceVO;
import com.planloom.common.exception.DeletionBlockerVO.Kind;
import com.planloom.common.exception.DeletionBlockerVO.TaskDependencyDeletionReferenceVO;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.decision.service.DecisionService.DeletedTarget;
import com.planloom.goal.mapper.GoalDeletionMapper;
import com.planloom.goal.mapper.GoalDeletionMapper.Acceptance;
import com.planloom.goal.mapper.GoalDeletionMapper.Investment;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.RouteDeletionMapper;
import com.planloom.goal.mapper.RouteDeletionMapper.Condition;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.vo.GoalDeletionPreviewVO;
import com.planloom.goal.model.vo.GoalHeaderVO.BlockReason;
import com.planloom.goal.model.vo.SharedTaskAttributionVO;
import com.planloom.goal.service.GoalDeletionService;
import com.planloom.goal.service.RouteDeletionResidue;
import com.planloom.goal.service.RouteDeletionResidue.Matches;
import com.planloom.pendingchange.service.PendingChangeDeletionService;
import com.planloom.rule.service.RuleCoreService;
import com.planloom.rule.service.RuleCoreService.GoalScopeChange;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.service.GoalTaskAttributionService;
import com.planloom.task.service.GoalTaskAttributionService.AffectedTask;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.goal.service.GoalChangeSupport.ref;

/**
 * 在同一事务中将目标及专属任务移出当前工作。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class GoalDeletionServiceImpl implements GoalDeletionService {
    private static final String OPERATION = "deleteGoal";
    private static final String TYPE = "GOAL";
    private final GoalMapper goals;
    private final RouteDeletionMapper route;
    private final GoalDeletionMapper facts;
    private final GoalTaskAttributionService tasks;
    private final DayPlanItemLookupService dayPlans;
    private final RuleCoreService rules;
    private final DecisionService decisions;
    private final PendingChangeDeletionService pending;
    private final RouteDeletionResidue residue;
    private final AuditService audit;
    private final BusinessDayService days;
    private final Clock clock;

    @Override
    public List<BlockReason> restrictions(long id) {
        List<Long> phases = goals.phases(id).stream().map(Phase::id).toList();
        List<Long> milestones = goals.milestones(id).stream().map(Milestone::id).toList();
        List<BlockReason> restrictions = new ArrayList<>();
        if (facts.hasInvestmentOrCorrection(id) || !facts.completions(id).isEmpty()
            || !route.proved(phases.toString(), milestones.toString()).isEmpty()
            || !route.accepted(phases.toString(), milestones.toString()).isEmpty()) {
            restrictions.add(BlockReason.HAS_BUSINESS_HISTORY);
        }
        if (pending.referencesAny(id, phases, milestones)) {
            restrictions.add(BlockReason.HAS_PENDING_CHANGE);
        }
        return restrictions;
    }

    @Override
    @Transactional(readOnly = true)
    public GoalDeletionPreviewVO preview(long id) {
        return inspect(require(id, false), clock.instant()).preview();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void delete(long id, PreviewedActionDTO input, String key) {
        if (audit.replay(key, OPERATION, false, input, id, ignored -> null) != null) {
            return;
        }
        Goal goal = require(id, true);
        if (goal.version() != input.baseVersion()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "目标版本已更新",
                problem -> problem.setVersionConflict(
                    new VersionConflict(goal.version(), VersionConflict.OperationEnum.DELETE, List.of())));
        }
        Instant now = clock.instant();
        Impact impact = inspect(goal, now);
        GoalDeletionPreviewVO preview = impact.preview();
        if (!preview.previewBasis().equals(input.previewBasis())) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.PREVIEW_OUTDATED, "删除影响已变化，请重新预览");
        }
        if (!preview.deletable()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "引用或业务历史阻止删除",
                problem -> problem.setDeletionBlockers(preview.blockers()));
        }

        long operation = audit.operation(OPERATION, false, now);
        tasks.deleteForGoal(id, impact.exclusiveTasks(), impact.sharedRoots(), operation, now);
        rules.unlinkDeletedGoal(id, operation, now);
        pending.removeTerminal(impact.terminal(), operation, now);
        decisions.unlinkDeletedTargets(impact.decisionTargets(), operation, now);
        impact.conditions()
            .forEach(condition -> audit.recordSoftDeletion(operation, "OUTCOME_CONDITION", condition, id, now));
        impact.milestones()
            .forEach(milestone -> audit.recordSoftDeletion(operation, "MILESTONE", milestone, id, now));
        impact.phases().forEach(phase -> audit.recordSoftDeletion(operation, "PHASE", phase, id, now));
        goals.update(Wrappers.<Goal>update().eq("id", id).set("deleted_at", now.toEpochMilli())
            .set("updated_at", now.toEpochMilli()).set("version", goal.version() + 1));
        audit.recordSoftDeletion(operation, TYPE, id, null, now);
        audit.record(key, OPERATION, false, input, id, 200, TYPE, id, operation, now);
    }

    private Impact inspect(Goal goal, Instant now) {
        long id = goal.id();
        List<Phase> phases = goals.phases(id);
        List<Milestone> milestones = goals.milestones(id);
        List<Long> phaseIds = phases.stream().map(Phase::id).toList();
        List<Long> milestoneIds = milestones.stream().map(Milestone::id).toList();
        List<Condition> conditions = facts.conditions(phaseIds.toString(), milestoneIds.toString());
        List<Long> conditionIds = conditions.stream().map(Condition::id).toList();
        List<AffectedTask> affectedTasks = tasks.affected(id);
        List<AffectedTask> exclusiveTasks = tasks.withDescendants(
            affectedTasks.stream().filter(task -> task.links().size() == 1).toList());
        List<AffectedTask> sharedRoots = affectedTasks.stream().filter(task -> task.links().size() > 1).toList();
        List<AffectedTask> sharedTasks = tasks.withDescendants(sharedRoots);
        List<Long> pendingIds = Stream.concat(relatedProposals(id, phaseIds, milestoneIds, false).stream(),
            exclusiveTasks.stream().flatMap(task -> proposals("TASK", task.id(), false))).distinct().toList();
        List<Long> terminal = relatedProposals(id, phaseIds, milestoneIds, true);
        Blockers blockers = blockers(goal, conditionIds, phaseIds, milestoneIds, pendingIds, exclusiveTasks, now);
        List<GoalScopeChange> affectedRules = rules.affectedByGoalDeletion(id);
        Matches mentions =
            residue.find(RefTargetType.GOAL, id, goal.name(), conditionIds, terminal, phaseIds, milestoneIds);
        List<DeletedTarget> decisionTargets = Stream.concat(Stream.of(new DeletedTarget(LinkTargetType.GOAL, id)),
            Stream.concat(phaseIds.stream().map(phase -> new DeletedTarget(LinkTargetType.PHASE, phase)),
                Stream.concat(
                    milestoneIds.stream().map(milestone -> new DeletedTarget(LinkTargetType.MILESTONE, milestone)),
                    exclusiveTasks.stream().map(task -> new DeletedTarget(LinkTargetType.TASK, task.id())))))
            .toList();
        List<List<Long>> decisionReferences = decisionTargets.stream()
            .map(target -> decisions.linkedDecisions(target.type(), target.id())).toList();
        List<SharedTaskAttributionVO> sharedAttributions = sharedTaskAttributions(id, sharedTasks);
        String basis = audit.previewBasis(OPERATION, List.of(goal.id(), goal.version(), phases, milestones, conditions,
            goals.precedences(id), pendingIds, terminal, blockers, exclusiveTasks, sharedTasks, sharedAttributions,
            tasks.periodsForGoal(id),
            affectedRules,
            decisionReferences,
            mentions.facts()));
        GoalDeletionPreviewVO preview = new GoalDeletionPreviewVO(basis, blockers.items().isEmpty(), blockers.items(),
            phases.stream().map(row -> ref(RefTargetType.PHASE, row.id(), row.name())).toList(),
            milestones.stream().map(row -> ref(RefTargetType.MILESTONE, row.id(), row.name())).toList(),
            conditions.size(), taskRefs(exclusiveTasks), taskRefs(sharedTasks), sharedAttributions,
            affectedRules.stream().filter(change -> change.remaining().goalIds().isEmpty())
                .map(GoalScopeChange::ref).toList(),
            mentions.notice());
        return new Impact(preview, phaseIds, milestoneIds, conditionIds, terminal, Set.copyOf(decisionTargets),
            exclusiveTasks, sharedRoots);
    }

    private Blockers blockers(Goal goal, List<Long> conditions, List<Long> phases, List<Long> milestones,
        List<Long> pendingIds, List<AffectedTask> exclusiveTasks, Instant now) {
        List<Investment> investment = facts.investments(goal.id());
        List<Long> corrections = facts.corrections(goal.id());
        List<Long> proofs = facts.proofs(conditions.toString());
        List<Acceptance> completion = facts.completions(goal.id());
        List<Acceptance> switches = facts.acceptances("PHASE", phases.toString());
        List<Acceptance> achievements = facts.acceptances("MILESTONE", milestones.toString());
        List<DeletionBlockerVO> items = new ArrayList<>();
        if (!investment.isEmpty()) {
            List<Long> seconds = investment.stream().map(Investment::seconds).filter(Objects::nonNull).toList();
            Long total = seconds.isEmpty() ? null : Long.valueOf(seconds.stream().mapToLong(Long::longValue).sum());
            items.add(new DeletionBlockerVO(Kind.EXECUTION_INVESTMENT, investment.size(), total,
                investment.stream().map(Investment::businessDate).distinct().sorted().toList(), List.of()));
        }
        addCount(items, Kind.ATTRIBUTION_CORRECTIONS, corrections.size());
        addHistory(items, Kind.COMPLETION_HISTORY, completion);
        addCount(items, Kind.OUTCOME_EVIDENCE, proofs.size());
        addHistory(items, Kind.PHASE_SWITCH_HISTORY, switches);
        addHistory(items, Kind.ACHIEVEMENT_HISTORY, achievements);
        addCount(items, Kind.PENDING_CHANGES, pendingIds.size());
        List<TaskDependencyDeletionReferenceVO> dependencies = tasks.externalDependencies(exclusiveTasks);
        if (!dependencies.isEmpty()) {
            items.add(new DeletionBlockerVO(Kind.EXTERNAL_TASK_DEPENDENCIES, dependencies.size(), null,
                List.of(), List.of(), dependencies, null));
        }
        List<DraftTaskDeletionReferenceVO> drafts = activeDraftReferences(exclusiveTasks, now);
        if (!drafts.isEmpty()) {
            items.add(new DeletionBlockerVO(Kind.ACTIVE_DRAFT_REFERENCES, drafts.size(), null,
                List.of(), List.of(), null, drafts));
        }
        return new Blockers(items, investment, corrections, proofs, completion, switches, achievements);
    }

    private List<DraftTaskDeletionReferenceVO> activeDraftReferences(List<AffectedTask> exclusiveTasks, Instant now) {
        if (exclusiveTasks.isEmpty()) {
            return List.of();
        }
        Map<Long, String> names = exclusiveTasks.stream()
            .collect(Collectors.toMap(AffectedTask::id, AffectedTask::name));
        return dayPlans.activeDraftTaskReferences(names.keySet(), days.currentDate(now)).stream()
            .map(row -> new DraftTaskDeletionReferenceVO(ref(RefTargetType.TASK, row.taskId(), names.get(row.taskId())),
                Long.toString(row.draftId()), row.date(),
                row.planItemId() == null ? null : row.planItemId().toString()))
            .toList();
    }

    private void addHistory(List<DeletionBlockerVO> items, Kind kind, List<Acceptance> history) {
        if (!history.isEmpty()) {
            items.add(new DeletionBlockerVO(kind, history.size(), null,
                history.stream().map(event -> days.currentDate(Instant.ofEpochMilli(event.occurredAt())))
                    .distinct().sorted().toList(),
                List.of()));
        }
    }

    private static void addCount(List<DeletionBlockerVO> items, Kind kind, int count) {
        if (count > 0) {
            items.add(new DeletionBlockerVO(kind, count, null, List.of(), List.of()));
        }
    }

    private List<Long> relatedProposals(long id, List<Long> phases, List<Long> milestones, boolean terminal) {
        return Stream.concat(proposals(TYPE, id, terminal), Stream.concat(
            phases.stream().flatMap(phase -> proposals("PHASE", phase, terminal)),
            milestones.stream().flatMap(milestone -> proposals("MILESTONE", milestone, terminal))))
            .distinct().toList();
    }

    private Stream<Long> proposals(String type, long id, boolean terminal) {
        return (terminal ? pending.terminal(type, id) : pending.references(type, id)).stream();
    }

    private static List<PreviewRefVO> taskRefs(List<AffectedTask> tasks) {
        return tasks.stream().map(task -> ref(RefTargetType.TASK, task.id(), task.name())).toList();
    }

    private List<SharedTaskAttributionVO> sharedTaskAttributions(long goalId, List<AffectedTask> shared) {
        if (shared.isEmpty()) {
            return List.of();
        }
        Set<Long> remainingIds = shared.stream().flatMap(task -> task.links().stream())
            .map(TaskGoalLink::goalId).filter(id -> id != goalId).collect(Collectors.toSet());
        Map<Long, String> names = goals.selectByIds(remainingIds).stream()
            .collect(Collectors.toMap(Goal::id, Goal::name));
        return shared.stream().map(task -> new SharedTaskAttributionVO(
            ref(RefTargetType.TASK, task.id(), task.name()),
            task.links().stream().map(TaskGoalLink::goalId).filter(id -> id != goalId)
                .map(id -> ref(RefTargetType.GOAL, id, names.get(id))).toList()))
            .toList();
    }

    private Goal require(long id, boolean writing) {
        Goal goal = goals.selectActiveById(id);
        if (goal != null) {
            return goal;
        }
        if (writing && audit.deleted(TYPE, id)) {
            throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "该目标已删除");
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到目标");
    }

    private record Impact(GoalDeletionPreviewVO preview, List<Long> phases, List<Long> milestones,
        List<Long> conditions, List<Long> terminal, Set<DeletedTarget> decisionTargets,
        List<AffectedTask> exclusiveTasks, List<AffectedTask> sharedRoots) {
    }

    private record Blockers(List<DeletionBlockerVO> items, List<Investment> investments, List<Long> corrections,
        List<Long> evidence, List<Acceptance> completion, List<Acceptance> switches, List<Acceptance> achievements) {
    }
}
