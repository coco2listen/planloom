package com.planloom.goal.service.impl;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.vo.GoalCompletionPreviewVO;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalCompletionService;
import com.planloom.goal.service.GoalLifecycleCore;
import com.planloom.goal.service.GoalLifecyclePreviewService;
import com.planloom.goal.service.GoalLifecyclePreviewService.GoalFacts;
import com.planloom.goal.service.GoalLifecyclePreviewService.VersionedTarget;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.service.TaskQueryService.AttributionPath;
import com.planloom.task.service.TaskQueryService.LifecycleTaskFacts;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.planloom.goal.service.GoalChangeSupport.ref;

/**
 * 按当前关联事实确认目标完成，仅写入目标状态与审计。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class GoalCompletionServiceImpl implements GoalCompletionService {
    /** 确认目标完成的契约操作标识。 */
    private static final String COMPLETE = "completeGoal";

    /** 撤销目标完成的契约操作标识。 */
    private static final String UNDO = "undoGoalCompletion";

    private final GoalChangeSupport support;

    private final GoalLifecyclePreviewService previews;

    private final GoalLifecycleCore lifecycle;

    private final GoalMapper mapper;

    private final GoalReadConverter views;

    private final AuditService audit;

    private final BusinessDayService businessDays;

    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public GoalCompletionPreviewVO preview(long id, VersionedActionDTO request) {
        Goal goal = support.existingGoal(id);
        GoalLifecycleCore.requireVersion(goal.version(), request.baseVersion(), false);
        return prepare(goal);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalHeaderVO complete(long id, PreviewedActionDTO request, String key) {
        Instant now = clock.instant();
        AuditService.Replay<GoalHeaderVO> replay =
            audit.replay(key, COMPLETE, false, request, id, saved -> header(saved.resourceId(), now));
        if (replay != null) {
            return replay.body();
        }
        Goal goal = support.existingGoal(id);
        GoalLifecycleCore.requireVersion(goal.version(), request.baseVersion(), true);
        GoalLifecyclePreviewService.verify(request.previewBasis(), prepare(goal).previewBasis());
        return changeStatus(goal, Goal.Status.COMPLETED, key, COMPLETE, request, now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalHeaderVO undo(long id, VersionedActionDTO request, String key) {
        Instant now = clock.instant();
        AuditService.Replay<GoalHeaderVO> replay =
            audit.replay(key, UNDO, false, request, id, saved -> header(saved.resourceId(), now));
        if (replay != null) {
            return replay.body();
        }
        Goal goal = support.existingGoal(id);
        GoalLifecycleCore.requireVersion(goal.version(), request.baseVersion(), false);
        if (goal.status() != Goal.Status.COMPLETED) {
            throw transition(goal, "目标当前状态不允许撤销完成");
        }
        if (goal.archivedAt() != null) {
            throw transition(goal, "请先取消归档，再撤销完成");
        }
        return changeStatus(goal, Goal.Status.ACTIVE, key, UNDO, request, now);
    }

    private GoalCompletionPreviewVO prepare(Goal goal) {
        if (goal.status() != Goal.Status.ACTIVE && goal.status() != Goal.Status.PAUSED) {
            throw transition(goal, "目标当前状态不允许确认完成");
        }
        GoalFacts facts = previews.goalFacts(goal.id());
        VersionedTarget target = new VersionedTarget(RefTargetType.GOAL, goal.id(), goal.version());
        CompletionFacts basisFacts = new CompletionFacts(
            facts.activePhases().stream().map(Phase::id).sorted().toList(),
            facts.openMilestones().stream().map(item -> new OpenMilestone(item.id(), item.status())).toList(),
            facts.todoTasks().stream().map(task -> taskImpact(goal.id(), task)).toList());
        String basis = previews.basis(COMPLETE, target, basisFacts);
        return new GoalCompletionPreviewVO(basis,
            facts.openMilestones().stream().map(item -> ref(RefTargetType.MILESTONE, item.id(), item.name())).toList(),
            facts.activePhases().stream().map(item -> ref(RefTargetType.PHASE, item.id(), item.name())).toList(),
            facts.todoTasks().stream().map(LifecycleTaskFacts::task).toList());
    }

    private static TaskImpact taskImpact(long goalId, LifecycleTaskFacts task) {
        List<AttributionPath> affected = task.paths().stream().filter(path -> path.goalId() == goalId).toList();
        boolean stillSchedulable = !task.blockedAncestor()
            && task.paths().stream().anyMatch(path -> path.goalId() != goalId && path.active());
        return new TaskImpact(task.task().id(), affected, task.blockedAncestor(), stillSchedulable);
    }

    private GoalHeaderVO changeStatus(Goal goal, Goal.Status status, String key, String operationName,
        Record request, Instant now) {
        long operation = audit.operation(operationName, false, now);
        lifecycle.setGoalStatus(goal, status, operation, now);
        audit.record(key, operationName, false, request, goal.id(), HttpStatus.OK.value(), "GOAL", goal.id(), operation,
            now);
        return header(goal.id(), now);
    }

    private GoalHeaderVO header(long id, Instant now) {
        return views.header(support.existingGoal(id), businessDays.currentDate(now), false, mapper.statusChangedAt(id));
    }

    private static BusinessException transition(Goal goal, String message) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, message,
            problem -> problem.setCurrentStatus(goal.status().name()));
    }

    private record CompletionFacts(List<Long> activePhases, List<OpenMilestone> openMilestones,
        List<TaskImpact> todoTasks) {
    }

    private record OpenMilestone(long id, Milestone.Status status) {
    }

    private record TaskImpact(String taskId, List<AttributionPath> affected, boolean blockedAncestor,
        boolean stillSchedulable) {
    }
}
