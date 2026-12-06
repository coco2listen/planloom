package com.planloom.task.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.service.GoalAttributionService;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService.PhaseRow;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.enums.TaskField;
import com.planloom.task.model.enums.TaskStatus;
import com.planloom.task.model.vo.TaskCompletionPreviewVO;
import com.planloom.task.model.vo.TaskCompletionResultVO;
import com.planloom.task.model.vo.TaskCompletionUndoPreviewVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.task.service.TaskCompletionParticipant;
import com.planloom.task.service.TaskCompletionService;
import com.planloom.task.service.TaskQueryService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TaskCompletionServiceImpl implements TaskCompletionService {
    private static final String TASK = "TASK";
    private static final String STATUS = "status";

    private final TaskMapper tasks;
    private final TaskQueryService queries;
    private final GoalAttributionService goals;
    private final TaskCompletionParticipant repetition;
    private final BusinessDayService days;
    private final Clock clock;

    @Override
    public TaskCompletionPreviewVO preview(long taskId) {
        Task task = requireTask(taskId);
        requireCompletable(task);
        return prepareCompletion(task, days.today()).preview();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskCompletionResultVO complete(long taskId) {
        Instant now = clock.instant();
        Completion plan = verifyCompletion(taskId, now);
        return applyCompletion(plan, now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskCompletionResultVO completeLinked(long taskId, VersionedActionDTO input, Instant now) {
        return applyCompletion(verifyCompletion(taskId, now), now);
    }

    @Override
    public TaskCompletionUndoPreviewVO previewUndo(long taskId) {
        Task task = requireTask(taskId);
        requireUndoable(task);
        return prepareUndo(task, days.today()).preview();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO undo(long taskId) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        Task task = requireTask(taskId);
        requireUndoable(task);
        Undo plan = prepareUndo(task, today);

        changeStatus(task, TaskStatus.TODO, null, now);
        if (plan.sequenceId() != null) {
            repetition.voidSequence(plan.sequenceId(), now);
        }
        return queries.view(taskId, today);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO setArchived(long taskId, boolean archive) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        Task task = requireTask(taskId);
        boolean terminal = task.status() == TaskStatus.COMPLETED || task.status() == TaskStatus.CANCELLED;
        boolean archived = task.archivedAt() != null;
        if (!terminal || archive == archived) {
            throw invalidTransition();
        }
        tasks.update(Wrappers.<Task>update().eq("id", taskId)
            .set("archived_at", archive ? now.toEpochMilli() : null)
            .set("updated_at", now.toEpochMilli()));
        return queries.view(taskId, today);
    }

    private Completion verifyCompletion(long taskId, Instant now) {
        Task task = requireTask(taskId);
        requireCompletable(task);
        Completion plan = prepareCompletion(task, days.currentDate(now));
        return plan;
    }

    private Completion prepareCompletion(Task task, LocalDate today) {
        List<Descendant> facts = tasks.subtree(task.id()).stream()
            .filter(row -> !row.id().equals(task.id()) && row.canComplete())
            .map(row -> new Descendant(ref(row.id(), row.name()), row.status())).toList();
        List<Integer> intervals = task.needsReview() && !repetition.hasWholeLearningCompletion(task.id())
            ? repetition.currentIntervals() : List.of();
        TaskCompletionPreviewVO preview = new TaskCompletionPreviewVO(ref(task.id(), task.name()),
            task.completionCriteria(), facts.stream().map(Descendant::task).toList(),
            TaskField.lockedAt(TaskStatus.COMPLETED), today, !intervals.isEmpty(),
            intervals.isEmpty() ? null : today.plusDays(intervals.getFirst()));
        return new Completion(task, intervals, preview);
    }

    private TaskCompletionResultVO applyCompletion(Completion plan, Instant now) {
        Task task = plan.task();
        LocalDate today = plan.preview().completionBusinessDate();
        days.fix(today);
        changeStatus(task, TaskStatus.COMPLETED, today, now);
        Long sequenceId =
            plan.intervals().isEmpty() ? null : repetition.open(task.id(), today, now, plan.intervals());
        TaskVO view = queries.view(task.id(), today);
        return new TaskCompletionResultVO(view, view.taskId(), today,
            sequenceId != null, sequenceId == null ? null : Long.toString(sequenceId));
    }

    private Undo prepareUndo(Task task, LocalDate today) {
        ReviewSequenceVO sequence = repetition.sequences(task.id(), today, false).stream()
            .filter(row -> row.status() != ReviewSequenceStatus.VOIDED && row.learningCompletion() == null).findFirst()
            .orElse(null);
        List<Descendant> successors = tasks.related(task.id()).stream().filter(row -> !row.predecessor())
            .map(row -> new Descendant(ref(row.id(), row.name()), row.status())).toList();
        PreviewRefVO sequenceRef = sequence == null ? null
            : new PreviewRefVO(RefTargetType.REVIEW_SEQUENCE, sequence.reviewSequenceId(), task.name(), false);
        int passed = sequence == null ? 0
            : (int)sequence.rounds().stream().filter(round -> round.passConfirmedAt() != null).count();
        TaskCompletionUndoPreviewVO preview = new TaskCompletionUndoPreviewVO(sequenceRef, passed,
            successors.stream().map(Descendant::task).toList());
        return new Undo(preview, sequence == null ? null : Long.valueOf(sequence.reviewSequenceId()));
    }

    private void changeStatus(Task task, TaskStatus next, LocalDate completedDate, Instant now) {
        tasks.update(Wrappers.<Task>update().eq("id", task.id()).set(STATUS, next.name())
            .set("completed_business_date", completedDate == null ? null : completedDate.toString())
            .set("updated_at", now.toEpochMilli()));
    }

    private Task requireTask(long id) {
        Task task = tasks.selectActiveById(id);
        if (task != null) {
            return task;
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
    }

    private static void requireCompletable(Task task) {
        if (!task.canComplete()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.TASK_NOT_COMPLETABLE, "当前任务状态不允许确认完成");
        }
    }

    private void requireUndoable(Task task) {
        if (task.archivedAt() != null || task.status() != TaskStatus.COMPLETED) {
            throw invalidTransition();
        }
        if (task.phaseId() == null) {
            return;
        }
        PhaseRow phase = goals.references(Set.of(), Set.of(task.phaseId())).phases().get(task.phaseId());
        if (phase == null) {
            return;
        }
        GoalRow goal = goals.references(Set.of(phase.goalId()), Set.of()).goals().get(phase.goalId());
        if (goal == null) {
            return;
        }
        boolean goalBlocked = goal.status() == Goal.Status.CANCELLED || goal.archivedAt() != null;
        if (goalBlocked) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.GOAL_STATUS_CONFLICT,
                "所属目标当前状态不允许撤销任务完成", problem -> problem.setGoalStatus(goal.status().name()));
        }
    }

    private static BusinessException invalidTransition() {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
            "当前任务状态不允许此操作");
    }

    private static PreviewRefVO ref(long id, String name) {
        return new PreviewRefVO(RefTargetType.TASK, Long.toString(id), name, false);
    }

    private record Descendant(PreviewRefVO task, TaskStatus status) {
    }

    private record Completion(Task task, List<Integer> intervals, TaskCompletionPreviewVO preview) {
    }

    private record Undo(TaskCompletionUndoPreviewVO preview, Long sequenceId) {
    }
}
