package com.planloom.goal.service;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.mapper.GoalMapper.ConditionRow;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.vo.GoalStatusImpactVO;
import com.planloom.goal.model.vo.MilestoneStatusImpactVO;
import com.planloom.goal.model.vo.PendingChangeInvalidationVO;
import com.planloom.goal.service.GoalLifecyclePreviewService.GoalFacts;
import com.planloom.goal.service.GoalLifecyclePreviewService.VersionedTarget;
import com.planloom.pendingchange.model.entity.PendingChange;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.service.PendingChangeExecutor.Execution;
import com.planloom.pendingchange.service.PendingChangeInvalidationService;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.AttributionPath;
import com.planloom.task.service.TaskQueryService.LifecycleTaskFacts;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import static com.planloom.goal.service.GoalChangeSupport.ref;

/**
 * 计算并执行生命周期变更，由 Web 与提议确认共享。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class GoalLifecycleCore {
    private final GoalMapper mapper;
    private final PhaseMapper phaseRows;

    private final GoalChangeSupport support;

    private final GoalLifecyclePreviewService previews;

    private final TaskQueryService tasks;

    private final PendingChangeInvalidationService invalidation;

    private final AuditService audit;

    /**
     * @param goal 当前目标
     * @param action 将执行的操作
     * @param now 操作时刻
     * @param excluded 已由提议审核处理的提议
     * @return 当前目标状态预览及执行
     */
    public Plan<GoalStatusImpactVO> goal(Goal goal, Action action, Instant now, Long excluded) {
        return goal(goal, action, now, excluded, null);
    }

    Plan<GoalStatusImpactVO> goal(Goal goal, Action action, Instant now, Long excluded,
        GoalStatusImpactVO originalCancellation) {
        Goal.Status to = action.goalStatus(goal.status());
        GoalFacts current = previews.goalFacts(goal.id());
        List<Phase> activePhases = current.activePhases();
        List<Milestone> openMilestones = current.openMilestones();
        List<PendingChange> pending =
            action == Action.CANCEL ? invalidation.affected(goal.id(), null, excluded) : List.of();
        Impact impact = impact(current.todoTasks(), path -> path.goalId() == goal.id(),
            path -> path.eligible(path.goalId() == goal.id() ? to : path.goalStatus(), path.milestoneStatus()));
        VersionedTarget target = new VersionedTarget(RefTargetType.GOAL, goal.id(), goal.version());
        GoalBasis goalBasis = new GoalBasis(goal.status(), to, activePhases.stream().map(Phase::id).sorted().toList(),
            openMilestones.stream().map(item -> new OpenMilestoneFact(item.id(), item.status())).toList(),
            taskFacts(current.todoTasks()), pendingIds(pending));
        // 仅提议审核可沿用旧依据。新预览即使没有只读对象，也保存空清单。
        boolean legacyCancellation = originalCancellation != null && originalCancellation.readOnlyObjects() == null;
        List<PreviewRefVO> readOnly = action == Action.CANCEL && !legacyCancellation ? readOnlyObjects(current) : null;
        Record facts = readOnly == null ? goalBasis : new GoalCancellationBasis(goalBasis, identities(readOnly));
        String basis = previews.basis(action.operation(true), target, facts);
        List<PendingChangeInvalidationVO> invalidations = pendingInvalidations(goal, current.milestones(), pending);
        GoalStatusImpactVO view = new GoalStatusImpactVO(basis, ref(RefTargetType.GOAL, goal.id(), goal.name()),
            goal.status(), to, phaseRefs(activePhases), milestoneRefs(openMilestones),
            impact.losing(), impact.regaining(), impact.shared().size(), pendingRefs(invalidations),
            impact.shared(), invalidations, readOnly);
        return new Plan<>(view, target, operation -> {
            setGoalStatus(goal, to, operation, now);
            invalidation.invalidate(pending, "目标已取消", operation, now);
            return goal.id();
        });
    }

    /**
     * @param milestone 当前里程碑
     * @param action 将执行的操作
     * @param now 操作时刻
     * @param excluded 已由提议审核处理的提议
     * @return 当前里程碑状态预览及执行
     */
    public Plan<MilestoneStatusImpactVO> milestone(Milestone milestone, Action action, Instant now, Long excluded) {
        Goal goal = support.requireGoal(milestone.goalId());
        Milestone.Status to = action.milestoneStatus(milestone.status());
        List<LifecycleTaskFacts> related = tasks.lifecycleFacts(goal.id(), milestone.id());
        Predicate<AttributionPath> affected = path -> Objects.equals(path.milestoneId(), milestone.id());
        Impact impact = impact(related, affected,
            path -> path.eligible(path.goalStatus(), affected.test(path) ? to : path.milestoneStatus()));
        List<ConditionRow> conditions = milestone.phaseId() == null ? List.of()
            : mapper.conditions(List.of(milestone.phaseId()), List.of()).stream()
                .filter(row -> Objects.equals(row.referencedMilestoneId(), milestone.id())).toList();
        List<PendingChange> pending = action == Action.CANCEL
            ? invalidation.affected(goal.id(), milestone.id(), excluded) : List.of();
        VersionedTarget target = new VersionedTarget(RefTargetType.MILESTONE, milestone.id(), milestone.version());
        String basis = previews.basis(action.operation(false), target, new MilestoneBasis(milestone.status(), to,
            conditions.stream().map(ConditionRow::id).sorted().toList(), taskFacts(related), pendingIds(pending)));
        List<PendingChangeInvalidationVO> invalidations = pendingInvalidations(goal, List.of(milestone), pending);
        MilestoneStatusImpactVO view = new MilestoneStatusImpactVO(basis,
            ref(RefTargetType.MILESTONE, milestone.id(), milestone.name()), milestone.status(), to,
            impact.losing(), impact.regaining(), conditions.stream().map(row -> ref(RefTargetType.OUTCOME_CONDITION,
                row.id(), row.content() == null ? phaseRows.selectById(row.phaseId()).name() : row.content())).toList(),
            pendingRefs(invalidations), impact.shared(), invalidations);
        return new Plan<>(view, target, operation -> {
            setMilestoneStatus(milestone, to, operation, now);
            invalidation.invalidate(pending, "里程碑已取消", operation, now);
            return milestone.id();
        });
    }

    /**
     * @param goal 原目标
     * @param to 目标的新状态
     * @param operation 审计操作标识
     * @param now 操作时刻
     */
    public void setGoalStatus(Goal goal, Goal.Status to, long operation, Instant now) {
        long version = goal.version() + 1;
        mapper.updateGoalLifecycle(goal.id(), to, goal.archivedAt(), version, now.toEpochMilli());
        audit.revision(operation, "GOAL", goal.id(), version, "status", goal.status(), to);
    }

    /**
     * @param milestone 原里程碑
     * @param to 里程碑的新状态
     * @param operation 审计操作标识
     * @param now 操作时刻
     */
    public void setMilestoneStatus(Milestone milestone, Milestone.Status to, long operation, Instant now) {
        long version = milestone.version() + 1;
        Long achievedAt = to == Milestone.Status.ACHIEVED ? now.toEpochMilli() : null;
        mapper.updateMilestoneLifecycle(milestone.id(), to, achievedAt, version, now.toEpochMilli());
        audit.revision(operation, "MILESTONE", milestone.id(), version, "status", milestone.status(), to);
        if (!Objects.equals(milestone.achievedAt(), achievedAt)) {
            audit.revision(operation, "MILESTONE", milestone.id(), version, "achievedAt",
                milestone.achievedAt() == null ? null : Instant.ofEpochMilli(milestone.achievedAt()),
                achievedAt == null ? null : Instant.ofEpochMilli(achievedAt));
        }
    }

    /**
     * @param actual 持久化的直接对象版本
     * @param expected 请求版本
     * @param previewed 请求已经确认过预览
     */
    public static void requireVersion(long actual, long expected, boolean previewed) {
        if (actual == expected) {
            return;
        }
        if (previewed) {
            throw GoalLifecyclePreviewService.outdated();
        }
        throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "对象版本已更新",
            problem -> problem.setVersionConflict(new VersionConflict(actual, VersionConflict.OperationEnum.MODIFY,
                List.of())));
    }

    private List<PreviewRefVO> readOnlyObjects(GoalFacts facts) {
        List<PreviewRefVO> objects = new ArrayList<>();
        objects.addAll(phaseRefs(facts.phases()));
        objects.addAll(milestoneRefs(facts.milestones()));
        List<Long> phaseIds = facts.phases().stream().map(Phase::id).toList();
        List<Long> milestoneIds = facts.milestones().stream().map(Milestone::id).toList();
        if (!phaseIds.isEmpty() || !milestoneIds.isEmpty()) {
            mapper.conditions(phaseIds, milestoneIds).stream().filter(row -> row.evidenceId() != null)
                .map(row -> ref(RefTargetType.OUTCOME_EVIDENCE, row.evidenceId(), row.content())).forEach(objects::add);
        }
        return objects;
    }

    private static List<ReferenceIdentity> identities(List<PreviewRefVO> refs) {
        return refs.stream().map(ref -> new ReferenceIdentity(ref.type(), ref.id()))
            .sorted(Comparator.comparing(ReferenceIdentity::type).thenComparing(ReferenceIdentity::id)).toList();
    }

    private static List<PreviewRefVO> phaseRefs(List<Phase> phases) {
        return phases.stream().map(phase -> ref(RefTargetType.PHASE, phase.id(), phase.name())).toList();
    }

    private static List<PreviewRefVO> milestoneRefs(List<Milestone> milestones) {
        return milestones.stream().map(item -> ref(RefTargetType.MILESTONE, item.id(), item.name())).toList();
    }

    private static List<PendingChangeInvalidationVO> pendingInvalidations(Goal goal, List<Milestone> milestones,
        List<PendingChange> pending) {
        if (pending.isEmpty()) {
            return List.of();
        }
        var milestoneRefs =
            milestoneRefs(milestones).stream().collect(Collectors.toMap(PreviewRefVO::id, item -> item));
        return pending.stream().map(row -> {
            PreviewRefVO target = row.targetType() == PendingChangeTargetType.GOAL
                ? ref(RefTargetType.GOAL, row.targetId(), goal.name())
                : milestoneRefs.getOrDefault(row.targetId().toString(),
                    new PreviewRefVO(RefTargetType.MILESTONE, row.targetId().toString(), null, true));
            return new PendingChangeInvalidationVO(Long.toString(row.id()), row.changeType(), target);
        }).toList();
    }

    private static List<PreviewRefVO> pendingRefs(List<PendingChangeInvalidationVO> invalidations) {
        return invalidations.stream().map(PendingChangeInvalidationVO::target).toList();
    }

    private static List<Long> pendingIds(List<PendingChange> pending) {
        return pending.stream().map(PendingChange::id).sorted().toList();
    }

    private static List<TaskFact> taskFacts(List<LifecycleTaskFacts> tasks) {
        return tasks.stream().map(task -> new TaskFact(task.task().id(), task.blockedAncestor(), task.paths()))
            .toList();
    }

    private static Impact impact(List<LifecycleTaskFacts> tasks, Predicate<AttributionPath> affected,
        Predicate<AttributionPath> afterwards) {
        List<PreviewRefVO> losing = new ArrayList<>();
        List<PreviewRefVO> regaining = new ArrayList<>();
        List<PreviewRefVO> shared = new ArrayList<>();
        for (LifecycleTaskFacts task : tasks) {
            if (task.blockedAncestor()) {
                continue;
            }
            boolean before = task.paths().stream().anyMatch(AttributionPath::active);
            boolean after = task.paths().stream().anyMatch(afterwards);
            if (before && !after) {
                losing.add(task.task());
            } else if (!before && after) {
                regaining.add(task.task());
            }
            boolean anotherPath = task.paths().stream().anyMatch(path -> !affected.test(path) && path.active());
            if (anotherPath) {
                shared.add(task.task());
            }
        }
        return new Impact(losing, regaining, shared);
    }

    /**
     * 影响预览、直接对象版本以及能在当前事务执行的写入。
     *
     * @param <V> 当前操作的预览类型
     * @author silas
     * @since 2026-11-20
     */
    public record Plan<V>(V preview, VersionedTarget target, Execution execution) {
    }

    /**
     * 目标及里程碑的共同操作。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Action {
        /** 暂停。 */
        PAUSE("pause", PendingChangeType.GOAL_PAUSE, PendingChangeType.MILESTONE_PAUSE),
        /** 恢复。 */
        RESUME("resume", PendingChangeType.GOAL_RESUME, PendingChangeType.MILESTONE_RESUME),
        /** 取消。 */
        CANCEL("cancel", PendingChangeType.GOAL_CANCEL, PendingChangeType.MILESTONE_CANCEL);

        private final String verb;

        private final PendingChangeType goalType;

        private final PendingChangeType milestoneType;

        Action(String verb, PendingChangeType goalType, PendingChangeType milestoneType) {
            this.verb = verb;
            this.goalType = goalType;
            this.milestoneType = milestoneType;
        }

        /** @return 目标操作或里程碑操作的契约名称 */
        public String operation(boolean goal) {
            return verb + (goal ? "Goal" : "Milestone");
        }

        /** @return 审核入口注册的变更类型 */
        public PendingChangeType type(boolean goal) {
            return goal ? goalType : milestoneType;
        }

        private Goal.Status goalStatus(Goal.Status from) {
            return switch (this) {
                case PAUSE -> from == Goal.Status.ACTIVE ? Goal.Status.PAUSED : invalidGoal(from);
                case RESUME -> from == Goal.Status.PAUSED ? Goal.Status.ACTIVE : invalidGoal(from);
                case CANCEL -> from == Goal.Status.ACTIVE || from == Goal.Status.PAUSED
                    ? Goal.Status.CANCELLED : invalidGoal(from);
            };
        }

        private Milestone.Status milestoneStatus(Milestone.Status from) {
            return switch (this) {
                case PAUSE -> from == Milestone.Status.NOT_ACHIEVED ? Milestone.Status.PAUSED : invalidMilestone(from);
                case RESUME -> from == Milestone.Status.PAUSED ? Milestone.Status.NOT_ACHIEVED : invalidMilestone(from);
                case CANCEL -> from == Milestone.Status.NOT_ACHIEVED || from == Milestone.Status.PAUSED
                    ? Milestone.Status.CANCELLED : invalidMilestone(from);
            };
        }

        private static BusinessException transition(String message, String from) {
            return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, message,
                problem -> problem.setCurrentStatus(from));
        }

        private static Goal.Status invalidGoal(Goal.Status from) {
            throw transition("目标当前状态不允许此操作", from.name());
        }

        private static Milestone.Status invalidMilestone(Milestone.Status from) {
            throw transition("里程碑当前状态不允许此操作", from.name());
        }
    }

    private record Impact(List<PreviewRefVO> losing, List<PreviewRefVO> regaining, List<PreviewRefVO> shared) {
    }

    private record GoalBasis(Goal.Status from, Goal.Status to, List<Long> activePhases,
        List<OpenMilestoneFact> openMilestones, List<TaskFact> tasks, List<Long> pending) {
    }

    private record GoalCancellationBasis(GoalBasis goal, List<ReferenceIdentity> readOnlyObjects) {
    }

    private record ReferenceIdentity(RefTargetType type, String id) {
    }

    private record MilestoneBasis(Milestone.Status from, Milestone.Status to, List<Long> conditions,
        List<TaskFact> tasks, List<Long> pending) {
    }

    private record OpenMilestoneFact(long id, Milestone.Status status) {
    }

    private record TaskFact(String id, boolean blockedAncestor, List<AttributionPath> paths) {
    }
}
