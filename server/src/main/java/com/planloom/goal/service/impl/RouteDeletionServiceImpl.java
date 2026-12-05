package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.DeletionBlockerVO.Kind;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.MilestoneMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.mapper.OutcomeEvidenceMapper;
import com.planloom.goal.mapper.RouteDeletionMapper;
import com.planloom.goal.mapper.RouteDeletionMapper.Condition;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeEvidence;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.RouteDeletionService;
import com.planloom.goal.service.RouteDeletionEligibility;
import com.planloom.task.service.TaskRouteAttributionService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.goal.service.GoalChangeSupport.ref;

@Service
@RequiredArgsConstructor
public class RouteDeletionServiceImpl implements RouteDeletionService {
    private final GoalMapper goals;
    private final PhaseMapper phaseRows;
    private final MilestoneMapper milestoneRows;
    private final RouteDeletionMapper deleting;
    private final OutcomeEvidenceMapper evidence;
    private final TaskRouteAttributionService taskAttribution;
    private final DecisionService decisions;
    private final GoalChangeSupport support;
    private final Clock clock;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deletePhase(long id) {
        execute(phase(id));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteMilestone(long id) {
        execute(milestone(id));
    }

    private void execute(Target target) {
        Impact impact = inspect(target);
        if (!impact.blockers().isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "引用或业务历史阻止永久删除",
                problem -> problem.setDeletionBlockers(impact.blockers()));
        }

        Instant now = clock.instant();
        decisions.unlinkDeletedTarget(target.linkType(), target.id(), now);
        List<Long> conditions = impact.conditions().stream().map(Condition::id).toList();
        if (!conditions.isEmpty()) {
            deleting.deleteConditions(conditions.toString());
        }
        if (target.phase()) {
            removePhase(target, now);
        } else {
            milestoneRows.deleteById(target.id());
        }
    }

    private void removePhase(Target target, Instant now) {
        Goal goal = goals.selectById(target.goalId());
        List<PhasePrecedence> beforeEdges = goals.precedences(goal.id());
        beforeEdges.stream().filter(edge -> incident(edge, target.id())).forEach(goals::deletePrecedence);
        phaseRows.deleteById(target.id());
        long version = goal.version() + 1;
        goals.updateRouteVersion(goal.id(), version, now.toEpochMilli());
    }

    private Impact inspect(Target target) {
        support.requireGoal(target.goalId());
        List<Condition> conditions = deleting.conditions(target.id(), target.phase());
        List<OutcomeEvidence> proofs = evidence(conditions);
        List<DeletionBlockerVO> blockers = new ArrayList<>();
        addReferences(blockers, Kind.TASK_ATTRIBUTIONS, tasks(target));
        if (!proofs.isEmpty()) {
            Map<Long, Condition> byId =
                conditions.stream().collect(Collectors.toMap(Condition::id, Function.identity()));
            blockers.add(new DeletionBlockerVO(Kind.OUTCOME_EVIDENCE, proofs.size(), null, List.of(), proofs.stream()
                .map(row -> byId.get(row.outcomeConditionId())).distinct()
                .map(condition -> ref(RefTargetType.OUTCOME_CONDITION, condition.id(), condition.content())).toList()));
        }
        if (target.accepted()) {
            blockers.add(new DeletionBlockerVO(target.phase() ? Kind.PHASE_SWITCH_HISTORY : Kind.ACHIEVEMENT_HISTORY,
                1, null, List.of(), List.of()));
        }
        if (target.phase()) {
            addReferences(blockers, Kind.DEPENDENCY_REFERENCES, goals.milestones(target.goalId()).stream()
                .filter(row -> Long.valueOf(target.id()).equals(row.phaseId()))
                .map(row -> ref(RefTargetType.MILESTONE, row.id(), row.name())).toList());
        } else {
            addReferences(blockers, Kind.EXIT_CONDITION_REFERENCES, deleting.exitReferences(target.id()).stream()
                .map(row -> ref(RefTargetType.OUTCOME_CONDITION, row.id(), row.content())).toList());
        }
        return new Impact(blockers, conditions);
    }

    private List<PreviewRefVO> tasks(Target target) {
        return target.phase() ? taskAttribution.referencesForPhase(target.id())
            : taskAttribution.referencesForMilestone(target.id());
    }

    private List<OutcomeEvidence> evidence(List<Condition> conditions) {
        return conditions.isEmpty() ? List.of() : evidence.selectList(Wrappers.<OutcomeEvidence>query()
            .in("outcome_condition_id", conditions.stream().map(Condition::id).toList()).orderByAsc("id"));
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
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到阶段");
        }
        boolean accepted = RouteDeletionEligibility.phaseHasStatusHistory(phase);
        return new Target(RefTargetType.PHASE, id, phase.goalId(), accepted);
    }

    private Target milestone(long id) {
        Milestone milestone = support.existingMilestone(id);
        return new Target(RefTargetType.MILESTONE, id, milestone.goalId(), milestone.achievedAt() != null);
    }

    private record Target(RefTargetType type, long id, long goalId, boolean accepted) {
        boolean phase() {
            return type == RefTargetType.PHASE;
        }

        LinkTargetType linkType() {
            return LinkTargetType.valueOf(type.name());
        }
    }

    private record Impact(List<DeletionBlockerVO> blockers, List<Condition> conditions) {
    }
}
