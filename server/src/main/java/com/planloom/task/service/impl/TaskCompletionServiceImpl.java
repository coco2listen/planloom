package com.planloom.task.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.OperationRevision;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.goal.service.OutcomeEvidenceReadService;
import com.planloom.goal.service.OutcomeEvidenceReadService.TaskEvidence;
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
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 任务完成只写任务自身，复习序列随同一次事务开启或作废。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TaskCompletionServiceImpl implements TaskCompletionService {
    private static final String TASK = "TASK";
    private static final String COMPLETE = "completeTask";
    private static final String UNDO = "undoTaskCompletion";
    private static final String STATUS = "status";
    private static final String SEQUENCE = "reviewSequenceId";

    private final TaskMapper tasks;
    private final TaskQueryService queries;
    private final TaskCompletionParticipant repetition;
    private final OutcomeEvidenceReadService outcomeEvidence;
    private final BusinessDayService days;
    private final Clock clock;
    private final AuditService audit;

    @Override
    public TaskCompletionPreviewVO preview(long taskId, VersionedActionDTO input) {
        Task task = requireTask(taskId, false);
        checkVersion(task, input.baseVersion(), false);
        requireCompletable(task);
        return prepareCompletion(task, days.today()).preview();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskCompletionResultVO complete(long taskId, PreviewedActionDTO input, String key) {
        Instant now = clock.instant();
        Replay<TaskCompletionResultVO> saved = audit.replay(key, COMPLETE, false, input, taskId,
            row -> replay(row.operationId(), now));
        if (saved != null) {
            return saved.body();
        }
        Completion plan = verifyCompletion(taskId, input, now, false);
        long operation = audit.operation(COMPLETE, false, now);
        TaskCompletionResultVO result = applyCompletion(plan, operation, now);
        audit.record(key, COMPLETE, false, input, taskId, HttpStatus.OK.value(), TASK, taskId, operation, now);
        return result;
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskCompletionResultVO completeLinked(long taskId, PreviewedActionDTO input, long operation, Instant now) {
        return applyCompletion(verifyCompletion(taskId, input, now, true), operation, now);
    }

    @Override
    public TaskCompletionResultVO replay(long operation, Instant now) {
        OperationRevision status = audit.operationRevision(operation, TASK, STATUS).orElseThrow();
        requireTask(status.entityId(), true);
        Instant completedAt = audit.source(operation).changedAt().toInstant();
        LocalDate date = days.currentDate(completedAt);
        String sequenceId = audit.operationRevision(operation, TASK, SEQUENCE)
            .map(OperationRevision::newValue).orElse(null);
        TaskVO view = queries.view(status.entityId(), days.currentDate(now), false);
        return new TaskCompletionResultVO(view, view.taskId(), status.entityVersion(), completedAt, date,
            sequenceId != null, sequenceId);
    }

    @Override
    public TaskCompletionUndoPreviewVO previewUndo(long taskId, VersionedActionDTO input) {
        Task task = requireTask(taskId, false);
        checkVersion(task, input.baseVersion(), false);
        requireUndoable(task);
        return prepareUndo(task, days.today()).preview();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO undo(long taskId, PreviewedActionDTO input, String key) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        Replay<TaskVO> saved = replayTask(key, UNDO, input, taskId, today);
        if (saved != null) {
            return saved.body();
        }
        Task task = requireTask(taskId, true);
        checkVersion(task, input.baseVersion(), false);
        requireUndoable(task);
        Undo plan = prepareUndo(task, today);
        verifyBasis(input.previewBasis(), plan.preview().previewBasis());

        long operation = audit.operation(UNDO, false, now);
        changeStatus(task, TaskStatus.TODO, null, null, now, operation);
        if (plan.sequenceId() != null) {
            repetition.voidSequence(plan.sequenceId(), operation, now);
        }
        audit.record(key, UNDO, false, input, taskId, HttpStatus.OK.value(), TASK, taskId, operation, now);
        return queries.view(taskId, today, false);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO setArchived(long taskId, VersionedActionDTO input, String key, boolean archive) {
        String action = archive ? "archiveTask" : "unarchiveTask";
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        Replay<TaskVO> saved = replayTask(key, action, input, taskId, today);
        if (saved != null) {
            return saved.body();
        }
        Task task = requireTask(taskId, true);
        checkVersion(task, input.baseVersion(), false);
        boolean terminal = task.status() == TaskStatus.COMPLETED || task.status() == TaskStatus.CANCELLED;
        boolean archived = task.archivedAt() != null;
        if (!terminal || archive == archived) {
            throw invalidTransition();
        }
        long operation = audit.operation(action, false, now);
        long version = task.version() + 1;
        Instant archivedAt = archive ? now : null;
        tasks.update(Wrappers.<Task>update().eq("id", taskId)
            .set("archived_at", archive ? now.toEpochMilli() : null)
            .set("version", version).set("updated_at", now.toEpochMilli()));
        audit.revision(operation, TASK, taskId, version, "archivedAt",
            archived ? Instant.ofEpochMilli(task.archivedAt()) : null, archivedAt);
        audit.record(key, action, false, input, taskId, HttpStatus.OK.value(), TASK, taskId, operation, now);
        return queries.view(taskId, today, false);
    }

    private Replay<TaskVO> replayTask(String key, String action, Object input, long taskId, LocalDate today) {
        return audit.replay(key, action, false, input, taskId, saved -> {
            requireTask(saved.resourceId(), true);
            return queries.view(saved.resourceId(), today, false);
        });
    }

    private Completion verifyCompletion(long taskId, PreviewedActionDTO input, Instant now, boolean linked) {
        Task task = requireTask(taskId, !linked);
        checkVersion(task, input.baseVersion(), linked);
        requireCompletable(task);
        Completion plan = prepareCompletion(task, days.currentDate(now));
        verifyBasis(input.previewBasis(), plan.preview().previewBasis());
        return plan;
    }

    private Completion prepareCompletion(Task task, LocalDate today) {
        List<Descendant> facts = tasks.subtree(task.id()).stream()
            .filter(row -> row.id() != task.id() && row.canComplete())
            .map(row -> new Descendant(ref(row.id(), row.name()), row.status())).toList();
        List<Integer> intervals = task.needsReview() && !repetition.hasWholeLearningCompletion(task.id())
            ? repetition.currentIntervals() : List.of();
        String basis = audit.previewBasis(COMPLETE, List.of(task.id(), task.version(), facts, today, intervals));
        TaskCompletionPreviewVO preview = new TaskCompletionPreviewVO(basis, ref(task.id(), task.name()),
            task.completionCriteria(), facts.stream().map(Descendant::task).toList(),
            TaskField.lockedAt(TaskStatus.COMPLETED), today, !intervals.isEmpty(),
            intervals.isEmpty() ? null : today.plusDays(intervals.getFirst()));
        return new Completion(task, intervals, preview);
    }

    private TaskCompletionResultVO applyCompletion(Completion plan, long operation, Instant now) {
        Task task = plan.task();
        LocalDate today = plan.preview().completionBusinessDate();
        days.fix(today);
        changeStatus(task, TaskStatus.COMPLETED, now, today, now, operation);
        Long sequenceId =
            plan.intervals().isEmpty() ? null : repetition.open(task.id(), operation, today, now, plan.intervals());
        if (sequenceId != null) {
            audit.revision(operation, TASK, task.id(), task.version() + 1, SEQUENCE, null, sequenceId);
        }
        TaskVO view = queries.view(task.id(), today, false);
        return new TaskCompletionResultVO(view, view.taskId(), view.version(), now, today,
            sequenceId != null, sequenceId == null ? null : Long.toString(sequenceId));
    }

    private Undo prepareUndo(Task task, LocalDate today) {
        ReviewSequenceVO sequence = repetition.sequences(task.id(), today, false).stream()
            .filter(row -> row.status() != ReviewSequenceStatus.VOIDED && row.learningCompletion() == null).findFirst()
            .orElse(null);
        List<Descendant> successors = tasks.related(task.id(), false).stream().filter(row -> !row.predecessor())
            .map(row -> new Descendant(ref(row.id(), row.name()), row.status())).toList();
        List<TaskEvidence> evidence = outcomeEvidence.supportedByTask(task.id());
        List<?> sequenceBasis = sequence == null ? List.of() : List.of(sequence.reviewSequenceId(),
            sequence.version(), sequence.rounds().stream().filter(round -> round.passConfirmedAt() != null)
                .map(round -> List.of(round.round(), round.passBusinessDate(), round.passConfirmedAt())).toList());
        String basis =
            audit.previewBasis(UNDO, List.of(task.id(), task.version(), sequenceBasis, successors, evidence));
        PreviewRefVO sequenceRef = sequence == null ? null
            : new PreviewRefVO(RefTargetType.REVIEW_SEQUENCE, sequence.reviewSequenceId(), task.name(), false);
        int passed = sequence == null ? 0
            : (int)sequence.rounds().stream().filter(round -> round.passConfirmedAt() != null).count();
        TaskCompletionUndoPreviewVO preview = new TaskCompletionUndoPreviewVO(basis, sequenceRef, passed,
            successors.stream().map(Descendant::task).toList(),
            evidence.stream().map(TaskEvidence::condition).toList());
        return new Undo(preview, sequence == null ? null : Long.valueOf(sequence.reviewSequenceId()));
    }

    private void changeStatus(Task task, TaskStatus next, Instant completedAt, LocalDate completedDate, Instant now,
        long operation) {
        long version = task.version() + 1;
        tasks.update(Wrappers.<Task>update().eq("id", task.id()).set(STATUS, next.name())
            .set("completed_at", completedAt == null ? null : completedAt.toEpochMilli())
            .set("completed_business_date", completedDate == null ? null : completedDate.toString())
            .set("version", version).set("updated_at", now.toEpochMilli()));
        audit.revision(operation, TASK, task.id(), version, STATUS, task.status(), next);
        audit.revision(operation, TASK, task.id(), version, "completedAt",
            task.completedAt() == null ? null : Instant.ofEpochMilli(task.completedAt()), completedAt);
        audit.revision(operation, TASK, task.id(), version, "completedBusinessDate", task.completedBusinessDate(),
            completedDate);
    }

    private Task requireTask(long id, boolean write) {
        Task task = tasks.selectActiveById(id);
        if (task != null) {
            return task;
        }
        if (write && tasks.wasDeleted(id)) {
            throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "任务已删除");
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
    }

    private static void checkVersion(Task task, long baseVersion, boolean linked) {
        if (task.version() != baseVersion) {
            throw new BusinessException(HttpStatus.CONFLICT,
                linked ? ProblemCode.TASK_CHANGED : ProblemCode.VERSION_CONFLICT, "任务已更新，请刷新后重试",
                problem -> problem.setVersionConflict(
                    new VersionConflict(task.version(), VersionConflict.OperationEnum.MODIFY, List.of())));
        }
    }

    private static void verifyBasis(String input, String refreshed) {
        if (!refreshed.equals(input)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.PREVIEW_OUTDATED, "预览已过期，请重新预览");
        }
    }

    private static void requireCompletable(Task task) {
        if (!task.canComplete()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.TASK_NOT_COMPLETABLE, "当前任务状态不允许确认完成");
        }
    }

    private static void requireUndoable(Task task) {
        if (task.archivedAt() != null || task.status() != TaskStatus.COMPLETED) {
            throw invalidTransition();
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
