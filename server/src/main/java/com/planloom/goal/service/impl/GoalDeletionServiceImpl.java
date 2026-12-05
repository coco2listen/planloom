package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.DeletionBlockerVO.Kind;
import com.planloom.common.exception.DeletionBlockerVO.TaskDependencyDeletionReferenceVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.decision.service.DecisionService.DeletedTarget;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.RouteDeletionMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.vo.GoalHeaderVO.BlockReason;
import com.planloom.goal.service.GoalDeletionService;
import com.planloom.goal.service.RouteDeletionEligibility;
import com.planloom.rule.service.RuleCoreService;
import com.planloom.task.service.GoalTaskAttributionService;
import com.planloom.task.service.GoalTaskAttributionService.AffectedTask;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GoalDeletionServiceImpl implements GoalDeletionService {
    private final GoalMapper goals;
    private final RouteDeletionMapper route;
    private final GoalTaskAttributionService tasks;
    private final RuleCoreService rules;
    private final DecisionService decisions;
    private final Clock clock;

    @Override
    public List<BlockReason> restrictions(long id) {
        Goal goal = goals.selectActiveById(id);
        if (goal == null) {
            return List.of();
        }
        List<Phase> phases = goals.phases(id);
        List<Milestone> milestones = goals.milestones(id);
        return historyBlockers(goal, phases, milestones).isEmpty() ? List.of()
            : List.of(BlockReason.HAS_BUSINESS_HISTORY);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void delete(long id) {
        Goal goal = goals.selectById(id);
        if (goal == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到目标");
        }
        if (goal.deletedAt() != null) {
            throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "该目标已删除");
        }
        List<Phase> phases = goals.phases(id);
        List<Milestone> milestones = goals.milestones(id);
        List<AffectedTask> affected = tasks.affected(id);
        List<AffectedTask> exclusive = tasks.withDescendants(
            affected.stream().filter(task -> task.links().size() == 1).toList());
        List<AffectedTask> sharedRoots = affected.stream().filter(task -> task.links().size() > 1).toList();
        List<DeletionBlockerVO> blockers = historyBlockers(goal, phases, milestones);
        List<TaskDependencyDeletionReferenceVO> dependencies = tasks.externalDependencies(exclusive);
        if (!dependencies.isEmpty()) {
            blockers.add(new DeletionBlockerVO(Kind.EXTERNAL_TASK_DEPENDENCIES, dependencies.size(), null,
                List.of(), List.of(), dependencies));
        }
        if (!blockers.isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "引用或业务历史阻止删除",
                problem -> problem.setDeletionBlockers(blockers));
        }

        Set<DeletedTarget> targets = new HashSet<>();
        targets.add(new DeletedTarget(LinkTargetType.GOAL, id));
        phases.forEach(phase -> targets.add(new DeletedTarget(LinkTargetType.PHASE, phase.id())));
        milestones.forEach(milestone -> targets.add(new DeletedTarget(LinkTargetType.MILESTONE, milestone.id())));
        exclusive.forEach(task -> targets.add(new DeletedTarget(LinkTargetType.TASK, task.id())));
        Instant now = clock.instant();
        tasks.deleteForGoal(id, exclusive, sharedRoots, now);
        rules.unlinkDeletedGoal(id, now);
        decisions.unlinkDeletedTargets(targets, now);
        goals.update(Wrappers.<Goal>update().eq("id", id).set("deleted_at", now.toEpochMilli())
            .set("updated_at", now.toEpochMilli()).set("version", goal.version() + 1));
    }

    private List<DeletionBlockerVO> historyBlockers(Goal goal, List<Phase> phases, List<Milestone> milestones) {
        List<DeletionBlockerVO> blockers = new ArrayList<>();
        List<Long> phaseIds = phases.stream().map(Phase::id).toList();
        List<Long> milestoneIds = milestones.stream().map(Milestone::id).toList();
        addCount(blockers, Kind.OUTCOME_EVIDENCE, route.proved(phaseIds.toString(), milestoneIds.toString()).size());
        addCount(blockers, Kind.COMPLETION_HISTORY, goal.status() == Goal.Status.COMPLETED ? 1 : 0);
        addCount(blockers, Kind.PHASE_SWITCH_HISTORY,
            (int)phases.stream().filter(RouteDeletionEligibility::phaseHasStatusHistory).count());
        addCount(blockers, Kind.ACHIEVEMENT_HISTORY,
            (int)milestones.stream().filter(row -> row.achievedAt() != null).count());
        return blockers;
    }

    private static void addCount(List<DeletionBlockerVO> items, Kind kind, int count) {
        if (count > 0) {
            items.add(new DeletionBlockerVO(kind, count, null, List.of(), List.of()));
        }
    }

}
