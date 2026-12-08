package com.planloom.task.service;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.DependencyGraph;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.patch.FieldEdits;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.decision.model.enums.DecisionEnums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.execution.service.ExecutionService;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.service.CrossLayerDependencyValidator;
import com.planloom.goal.service.GoalAttributionService;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService.PhaseRow;
import com.planloom.repetition.service.ReviewSequenceService;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.mapper.ItemProcessingRecordMapper;
import com.planloom.task.mapper.TaskGraphMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.mapper.TaskMapper.TaskReferenceRow;
import com.planloom.task.mapper.TaskNoteMapper;
import com.planloom.task.mapper.TaskNoteMapper.NoteRow;
import com.planloom.task.model.dto.TaskRequestDTO.CreateRootTaskDTO;
import com.planloom.task.model.dto.TaskRequestDTO.CreateTaskDTO;
import com.planloom.task.model.dto.TaskRequestDTO.CreateTaskDependencyDTO;
import com.planloom.task.model.dto.TaskRequestDTO.TaskDependencyDTO;
import com.planloom.task.model.dto.TaskRequestDTO.TaskExecutionFactSearchDTO;
import com.planloom.task.model.dto.TaskRequestDTO.TaskListQueryDTO;
import com.planloom.task.model.dto.TaskRequestDTO.UpdateTaskDTO;
import com.planloom.task.model.dto.TaskRequestDTO.UpdateTaskDetailsDTO;
import com.planloom.task.model.dto.TaskRequestDTO.UpdateTaskNoteDTO;
import com.planloom.task.model.entity.ItemProcessingRecord;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskDependency;
import com.planloom.task.model.enums.TaskEnums.TaskAction;
import com.planloom.task.model.enums.TaskEnums.TaskField;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import com.planloom.task.model.vo.TaskResponseVO.TaskDeletionPreviewVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskListVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskNoteVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskNotesVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskVO;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@RequiredArgsConstructor
public class TaskService {
    private static final Pattern DEPENDENCY_REASON_TEXT = Pattern.compile(
        "[^\\u0000-\\u0020\\u007f-\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]");

    private final TaskMapper tasks;
    private final TaskGraphMapper graph;
    private final CrossLayerDependencyValidator crossLayerDependencies;
    private final TaskNoteMapper notes;
    private final ItemProcessingRecordMapper processingRecords;
    private final TaskQueryService queries;
    private final GoalAttributionService goals;
    private final ScheduleService schedule;
    private final BusinessDayService businessDays;
    private final DayPlanItemLookupService plans;
    private final ExecutionService execution;
    private final ReviewSequenceService repetition;
    private final DecisionService decisions;
    private final IdentifierGenerator identifiers;
    private final Clock clock;

    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO create(CreateTaskDTO request) {
        return createOne(request);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO createRoot(CreateRootTaskDTO request) {
        return createOne(CreateTaskDTO.builder().name(request.name()).activityTagId(request.activityTagId())
            .priority(request.priority()).dueDate(request.dueDate()).estimatedMinutes(request.estimatedMinutes())
            .completionCriteria(request.completionCriteria()).executionScope(request.executionScope())
            .phaseId(request.phaseId()).build());
    }

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void createNested(List<NestedTask> input, Instant now) {
        if (input.isEmpty()) {
            return;
        }
        long time = now.toEpochMilli();
        Set<Long> allowedIds = input.stream().map(NestedTask::taskId).collect(Collectors.toCollection(HashSet::new));
        Set<Long> existingReferences = new HashSet<>();
        Set<Long> activityTagIds = new HashSet<>();
        List<ParentChange> parents = new ArrayList<>();
        List<TaskDependency> dependencies = new ArrayList<>();
        for (NestedTask nested : input) {
            CreateTaskDTO task = nested.request();
            Long parent = refId(task.parentTaskId());
            if (parent != null) {
                parents.add(new ParentChange(nested.taskId(), parent));
                existingReferences.add(parent);
            }
            if (task.activityTagId() != null) {
                activityTagIds.add(id(task.activityTagId(), ProblemCode.ACTIVITY_TAG_UNAVAILABLE));
            }
            Set<Long> targets = new HashSet<>();
            for (CreateTaskDependencyDTO dependency : task.dependencies()) {
                long target = id(dependency.dependsOnTaskId(), ProblemCode.REFERENCE_INVALID);
                if (!targets.add(target)) {
                    throw invalid(ProblemCode.REFERENCE_INVALID, "同一任务不可重复指定依赖目标");
                }
                existingReferences.add(target);
                requireDependencyReason(dependency.unmetReason());
                dependencies.add(new TaskDependency(nested.taskId(), target, dependency.unmetReason(), time, time));
            }
        }
        existingReferences.removeAll(allowedIds);
        if (!existingReferences.isEmpty()
            && tasks.countReferences(existingReferences.toString()) != existingReferences.size()) {
            throw invalid(ProblemCode.REFERENCE_INVALID, "父任务或依赖任务不存在");
        }
        validateActivityTags(activityTagIds);
        for (NestedTask nested : input) {
            Long phaseId = refId(nested.request().phaseId());
            requirePhase(phaseId);
            CreateTaskDTO in = nested.request();
            tasks.insert(new Task(nested.taskId(), null, phaseId, in.name(), in.description(),
                in.activityTagId() == null ? null : id(in.activityTagId(), ProblemCode.ACTIVITY_TAG_UNAVAILABLE),
                Objects.requireNonNullElse(in.priority(), Priority.MEDIUM), in.dueDate(), in.estimatedMinutes(),
                in.completionCriteria(), in.executionScope(), in.materials(), in.steps(), in.needsReview(),
                TaskStatus.TODO, null, null, time, time, null));
        }
        applyGraph(parents, dependencies, Set.of());
        if (!dependencies.isEmpty()) {
            crossLayerDependencies.validate();
        }
    }

    public TaskListVO list(TaskListQueryDTO query) {
        return queries.list(query);
    }

    public TaskExecutionHistoryPageVO executionHistory(long taskId, String before, int limit) {
        return queries.executionHistory(taskId, before, limit);
    }

    public TaskExecutionFactsPageVO searchExecutionFacts(long taskId, TaskExecutionFactSearchDTO query) {
        return queries.searchExecutionFacts(taskId, query);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO update(long id, UpdateTaskDTO request) {
        return edit(id, request.details(), request);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO updateDetails(long id, UpdateTaskDetailsDTO request) {
        return edit(id, request, null);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO transition(long id, TaskAction action) {
        Instant now = clock.instant();
        Task task = requireTask(id);
        TaskStatus next = requireTransition(task, action);
        if (action == TaskAction.RESTORE) {
            requirePhase(task.phaseId());
        }
        writeStatus(task, next, now);
        return queries.view(id, businessDays.currentDate(now));
    }

    public Runnable prepareRouteScope(long taskId, UpdateTaskDetailsDTO request, Instant now) {
        Task task = requireTask(taskId);
        if (task.archivedAt() != null) {
            throw locked("status");
        }
        FieldEdits edits = new FieldEdits();
        UpdateWrapper<Task> fields = editDetails(request, task, edits);
        edits.requireSubmitted();
        return () -> {
            if (edits.changed()) {
                writeDetails(requireTask(taskId), fields, now);
            }
        };
    }

    public Runnable prepareRouteCancellation(long taskId, Instant now) {
        TaskStatus next = requireTransition(requireTask(taskId), TaskAction.CANCEL);
        return () -> writeStatus(requireTask(taskId), next, now);
    }

    @Transactional(readOnly = true)
    public TaskDeletionPreviewVO previewDeletion(long id) {
        requireReference(id);
        List<DeletionBlockerVO> blockers = deletionBlockers(id);
        int noteCount = notes.list(id, null).size();
        return new TaskDeletionPreviewVO(blockers.isEmpty(), blockers, List.of(), noteCount == 0 ? null : noteCount);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void delete(long id) {
        TaskReferenceRow task = requireReference(id);
        List<DeletionBlockerVO> blockers = deletionBlockers(id);
        if (!blockers.isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.DELETION_BLOCKED, "任务仍有子任务",
                problem -> problem.setDeletionBlockers(blockers));
        }
        plans.preserveDeletedTaskName(id, task.name());
        execution.preserveDeletedTaskName(id, task.name());
        repetition.preserveDeletedTaskName(id, task.name());
        processingRecords
            .update(Wrappers.<ItemProcessingRecord>update().eq("task_id", id).set("task_name", task.name()));
        decisions.unlinkDeletedTarget(LinkTargetType.TASK, id);
        tasks.deleteById(id);
    }

    @Transactional(readOnly = true)
    public TaskNotesVO listNotes(long taskId, String stageName) {
        requireTask(taskId);
        List<TaskNoteVO> items = notes.list(taskId, normalizedStage(stageName)).stream()
            .map(row -> noteView(taskId, row)).toList();
        return new TaskNotesVO(items, items.size());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public TaskNoteVO updateNote(long taskId, UpdateTaskNoteDTO change) {
        requireTask(taskId);
        String stage = normalizedStage(change.stageName());
        String stageKey = stage == null ? "" : stage;
        NoteRow previous = notes.list(taskId, stageKey).stream().filter(r -> r.kind() == change.kind())
            .findFirst().orElse(null);
        String before = previous == null ? null : previous.content();
        String after = change.content().isBlank() ? null : change.content();
        if (Objects.equals(before, after)) {
            return previous == null ? new TaskNoteVO(Long.toString(taskId), stage, change.kind(), null, null)
                : noteView(taskId, previous);
        }
        if (after == null) {
            notes.clear(taskId, stageKey, change.kind());
            return new TaskNoteVO(Long.toString(taskId), stage, change.kind(), null, null);
        }
        NoteRow stored = new NoteRow(stageKey, change.kind(), after, clock.millis());
        notes.save(taskId, stored);
        return noteView(taskId, stored);
    }

    private void applyGraph(List<ParentChange> parents, List<TaskDependency> dependencies, Set<Long> replacedSources) {
        if (TransactionSynchronizationManager.isCurrentTransactionReadOnly()) {
            throw new IllegalStateException("任务图变更需要写事务");
        }
        if (parents.isEmpty() && dependencies.isEmpty() && replacedSources.isEmpty()) {
            return;
        }
        Map<Long, List<Long>> hierarchy = new LinkedHashMap<>();
        graph.taskRows()
            .forEach(r -> hierarchy.put(r.taskId(), r.parentId() == null ? List.of() : List.of(r.parentId())));
        parents.forEach(c -> hierarchy.put(c.taskId(), c.parentId() == null ? List.of() : List.of(c.parentId())));
        DependencyGraph<Long> parentGraph = new DependencyGraph<>(hierarchy);
        parentGraph.cycle().ifPresent(path -> {
            throw graphInvalid(GraphViolation.Relation.TASK_PARENT, GraphViolation.Kind.CYCLE, path);
        });
        Map<Long, List<Long>> outgoing = new LinkedHashMap<>();
        graph.dependencies().stream().filter(e -> !replacedSources.contains(e.taskId()))
            .forEach(e -> outgoing.computeIfAbsent(e.taskId(), k -> new ArrayList<>()).add(e.dependsOnTaskId()));
        dependencies
            .forEach(e -> outgoing.computeIfAbsent(e.taskId(), k -> new ArrayList<>()).add(e.dependsOnTaskId()));
        new DependencyGraph<>(outgoing).cycle().ifPresent(path -> {
            throw graphInvalid(GraphViolation.Relation.TASK_DEPENDENCY, GraphViolation.Kind.CYCLE, path);
        });
        outgoing.forEach((taskId, predecessors) -> predecessors.forEach(pred -> {
            parentGraph.path(taskId, pred).ifPresent(path -> {
                throw graphInvalid(GraphViolation.Relation.TASK_DEPENDENCY, GraphViolation.Kind.ANCESTOR, path);
            });
            parentGraph.path(pred, taskId).ifPresent(path -> {
                throw graphInvalid(GraphViolation.Relation.TASK_DEPENDENCY, GraphViolation.Kind.DESCENDANT, path);
            });
        }));
        parents.forEach(c -> tasks.update(Wrappers.<Task>update().eq("id", c.taskId()).set("parent_id", c.parentId())));
        replacedSources.forEach(graph::deleteDependencies);
        dependencies.forEach(graph::insertDependency);
    }

    private List<DeletionBlockerVO> deletionBlockers(long id) {
        List<PreviewRefVO> refs = tasks.children(id).stream()
            .map(c -> new PreviewRefVO(RefTargetType.TASK, Long.toString(c.id()), c.name(), false)).toList();
        return refs.isEmpty() ? List.of()
            : List.of(new DeletionBlockerVO(DeletionBlockerVO.Kind.SUBTASKS, refs.size(), null, List.of(), refs));
    }

    private TaskReferenceRow requireReference(long id) {
        TaskReferenceRow task = tasks.reference(id);
        if (task == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到任务");
        }
        return task;
    }

    private void writeStatus(Task task, TaskStatus next, Instant now) {
        tasks.update(Wrappers.<Task>update().eq("id", task.id()).set("status", next.name())
            .set("updated_at", now.toEpochMilli()));
    }

    private void writeDetails(Task task, UpdateWrapper<Task> fields, Instant now) {
        tasks.update(fields.eq("id", task.id()).set("updated_at", now.toEpochMilli()));
    }

    private TaskVO edit(long id, UpdateTaskDetailsDTO input, UpdateTaskDTO relations) {
        boolean editRelations = relations != null;
        Instant now = clock.instant();
        Task task = requireTask(id);
        if (task.archivedAt() != null) {
            throw locked("status");
        }
        FieldEdits attributes = new FieldEdits();
        UpdateWrapper<Task> fields = editDetails(input, task, attributes);
        FieldEdits structure = new FieldEdits();
        RelationEdits graphEdits = null;
        boolean parentSubmitted = editRelations && present(relations.parentTaskId());
        boolean addsPhaseMembership = false;
        boolean dependenciesSubmitted = editRelations && relations.dependencies() != null;
        if (editRelations && present(relations.phaseId())) {
            Long phaseId = refId(relations.phaseId().get());
            if (!Objects.equals(phaseId, task.phaseId())) {
                requireUnarchivedGoal(task.phaseId());
                requirePhase(phaseId);
                addsPhaseMembership = phaseId != null;
            }
            attributes.submitNullable("phaseId", task.phaseId(), JsonNullable.of(phaseId));
            fields.set(attributes.changed("phaseId"), "phase_id", phaseId);
        }
        if (parentSubmitted || dependenciesSubmitted) {
            graphEdits = editRelations(relations, task, structure);
            structure.requireSubmitted();
        } else {
            attributes.requireSubmitted();
        }
        if (attributes.changed() || structure.changed()) {
            if (structure.changed()) {
                applyRelations(task, graphEdits, structure, now.toEpochMilli());
            }
            writeDetails(task, fields, now);
            boolean addsDependency = graphEdits != null && graphEdits.addsDependency();
            if (addsPhaseMembership || addsDependency) {
                crossLayerDependencies.validate();
            }
        }
        return queries.view(id, businessDays.currentDate(now));
    }

    private UpdateWrapper<Task> editDetails(UpdateTaskDetailsDTO input, Task task, FieldEdits edits) {
        String name = edits.submit(TaskField.NAME.getEditName(), task.name(), input.name());
        String description = edits.submitNullable(TaskField.DESCRIPTION.getEditName(), task.description(),
            input.description());
        Long activityTagId = task.activityTagId();
        if (input.activityTagId() != null) {
            long proposed = id(input.activityTagId(), ProblemCode.ACTIVITY_TAG_UNAVAILABLE);
            validateActivityTags(Set.of(proposed));
            activityTagId = edits.submitNullable(TaskField.ACTIVITY_TAG.getEditName(), task.activityTagId(),
                JsonNullable.of(proposed));
        }
        Priority priority = edits.submit(TaskField.PRIORITY.getEditName(), task.priority(), input.priority());
        LocalDate dueDate = edits.submitNullable(TaskField.DUE_DATE.getEditName(), task.dueDate(), input.dueDate());
        Integer estimate = edits.submitNullable(TaskField.ESTIMATED_MINUTES.getEditName(), task.estimatedMinutes(),
            input.estimatedMinutes());
        String criteria = edits.submitNullable(TaskField.COMPLETION_CRITERIA.getEditName(), task.completionCriteria(),
            input.completionCriteria());
        String scope = edits.submitNullable(TaskField.EXECUTION_SCOPE.getEditName(), task.executionScope(),
            input.executionScope());
        String waitingFor = edits.submitNullable(TaskField.WAITING_FOR.getEditName(), task.waitingFor(),
            input.waitingFor());
        String materials = edits.submitNullable(TaskField.MATERIALS.getEditName(), task.materials(), input.materials());
        String steps = edits.submitNullable(TaskField.STEPS.getEditName(), task.steps(), input.steps());
        boolean needsReview = edits.submit(TaskField.NEEDS_REVIEW.getEditName(), task.needsReview(),
            input.needsReview());
        for (TaskField field : TaskField.lockedAt(task.status())) {
            if (edits.changed(field.getEditName())) {
                throw locked(field.getEditName());
            }
        }
        return Wrappers.<Task>update()
            .set(edits.changed(TaskField.NAME.getEditName()), "name", name)
            .set(edits.changed(TaskField.DESCRIPTION.getEditName()), "description", description)
            .set(edits.changed(TaskField.ACTIVITY_TAG.getEditName()), "activity_tag_id", activityTagId)
            .set(edits.changed(TaskField.PRIORITY.getEditName()), "priority", priority.name())
            .set(edits.changed(TaskField.DUE_DATE.getEditName()), "due_date", dueDate)
            .set(edits.changed(TaskField.ESTIMATED_MINUTES.getEditName()), "estimated_minutes", estimate)
            .set(edits.changed(TaskField.COMPLETION_CRITERIA.getEditName()), "completion_criteria", criteria)
            .set(edits.changed(TaskField.EXECUTION_SCOPE.getEditName()), "execution_scope", scope)
            .set(edits.changed(TaskField.WAITING_FOR.getEditName()), "waiting_for", waitingFor)
            .set(edits.changed(TaskField.MATERIALS.getEditName()), "materials", materials)
            .set(edits.changed(TaskField.STEPS.getEditName()), "steps", steps)
            .set(edits.changed(TaskField.NEEDS_REVIEW.getEditName()), "needs_review", needsReview);
    }

    private RelationEdits editRelations(UpdateTaskDTO request, Task task, FieldEdits edits) {
        Long parent = task.parentId();
        if (present(request.parentTaskId())) {
            Long proposed = refId(request.parentTaskId().get());
            if (proposed != null && tasks.selectActiveById(proposed) == null) {
                throw invalid(ProblemCode.REFERENCE_INVALID, "父任务不存在");
            }
            parent = edits.submitNullable("parent", parent, JsonNullable.of(proposed));
        }
        List<TaskDependency> oldEdges = request.dependencies() == null ? List.of() : tasks.dependencies(task.id());
        List<TaskDependencyDTO> nextEdges = request.dependencies() == null ? List.of()
            : editDependencies(request.dependencies(), oldEdges, edits);
        return new RelationEdits(parent, oldEdges, nextEdges);
    }

    private List<TaskDependencyDTO> editDependencies(List<TaskDependencyDTO> submitted, List<TaskDependency> oldEdges,
        FieldEdits edits) {
        Map<Long, TaskDependency> previousByTarget = oldEdges.stream()
            .collect(Collectors.toMap(TaskDependency::dependsOnTaskId, Function.identity()));
        Set<Long> targets = new HashSet<>();
        List<TaskDependencyDTO> normalized = submitted.stream().map(edge -> {
            long target = id(edge.dependsOnTaskId(), ProblemCode.REFERENCE_INVALID);
            if (!targets.add(target)) {
                throw invalid(ProblemCode.REFERENCE_INVALID, "同一任务不可重复指定依赖目标");
            }
            String reason = edge.unmetReason();
            TaskDependency previous = previousByTarget.get(target);
            if (reason == null && previous != null) {
                reason = previous.unmetReason();
            } else {
                requireDependencyReason(reason);
            }
            return new TaskDependencyDTO(Long.toString(target), reason);
        }).sorted(Comparator.comparingLong(e -> Long.parseLong(e.dependsOnTaskId()))).toList();
        if (!targets.isEmpty() && tasks.countReferences(targets.toString()) != targets.size()) {
            throw invalid(ProblemCode.REFERENCE_INVALID, "依赖任务不存在");
        }
        List<TaskDependencyDTO> previous = oldEdges.stream()
            .map(e -> new TaskDependencyDTO(Long.toString(e.dependsOnTaskId()), e.unmetReason())).toList();
        return edits.submitNullable("dependencies", previous, JsonNullable.of(normalized));
    }

    private void applyRelations(Task task, RelationEdits changes, FieldEdits edits, long time) {
        long id = task.id();
        List<ParentChange> parents = edits.changed("parent")
            ? List.of(new ParentChange(id, changes.parent())) : List.of();
        boolean replace = edits.changed("dependencies");
        Map<Long, TaskDependency> oldEdges = changes.oldEdges().stream()
            .collect(Collectors.toMap(TaskDependency::dependsOnTaskId, Function.identity()));
        List<TaskDependency> edges = replace ? changes.nextEdges().stream().map(e -> {
            TaskDependency prev = oldEdges.get(Long.parseLong(e.dependsOnTaskId()));
            if (prev != null && Objects.equals(prev.unmetReason(), e.unmetReason())) {
                return prev;
            }
            return new TaskDependency(id, Long.parseLong(e.dependsOnTaskId()), e.unmetReason(),
                e.unmetReason() == null ? null : time, prev == null ? time : prev.createdAt());
        }).toList() : List.of();
        applyGraph(parents, edges, replace ? Set.of(id) : Set.of());
    }

    private TaskVO createOne(CreateTaskDTO task) {
        Instant now = clock.instant();
        long id = identifiers.nextId(task).longValue();
        createNested(List.of(new NestedTask(id, task)), now);
        return queries.view(id, businessDays.currentDate(now));
    }

    private void validateActivityTags(Set<Long> ids) {
        Map<Long, ActivityTagVO> tags = schedule.tags(ids);
        boolean invalidTag = tags.values().stream()
            .anyMatch(t -> t.category() != ActivityTagCategory.TASK || t.disabledAt() != null);
        if (tags.size() != ids.size() || invalidTag) {
            throw invalid(ProblemCode.ACTIVITY_TAG_UNAVAILABLE, "任务活动标签不存在、已停用或类别不符");
        }
    }

    private void requireUnarchivedGoal(Long phaseId) {
        if (phaseId == null) {
            return;
        }
        PhaseRow phase = goals.references(Set.of(), Set.of(phaseId)).phases().get(phaseId);
        if (phase == null) {
            return;
        }
        GoalRow goal = goals.references(Set.of(phase.goalId()), Set.of()).goals().get(phase.goalId());
        if (goal != null && goal.archivedAt() != null) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.GOAL_STATUS_CONFLICT,
                "目标已归档，不能变更所属任务归属", problem -> problem.setGoalStatus(goal.status().name()));
        }
    }

    private void requirePhase(Long phaseId) {
        if (phaseId == null) {
            return;
        }
        PhaseRow phase = goals.references(Set.of(), Set.of(phaseId)).phases().get(phaseId);
        if (phase == null) {
            throw invalid(ProblemCode.REFERENCE_INVALID, "所属阶段不存在");
        }
        GoalRow goal = goals.references(Set.of(phase.goalId()), Set.of()).goals().get(phase.goalId());
        boolean invalidGoal = goal.status() == Status.CANCELLED || goal.archivedAt() != null;
        if (invalidGoal || phase.status() == com.planloom.goal.model.entity.Phase.Status.CANCELLED) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.GOAL_STATUS_CONFLICT,
                "不能将任务归属到已取消或已归档的目标或已取消的阶段",
                problem -> problem.setGoalStatus(goal.status().name()));
        }
    }

    private Task requireTask(long id) {
        Task task = tasks.selectActiveById(id);
        if (task == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        return task;
    }

    private static TaskStatus requireTransition(Task task, TaskAction action) {
        TaskStatus next = task.archivedAt() == null ? action.transitionFrom(task.status()) : null;
        if (next == null) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                "当前状态不允许此操作");
        }
        return next;
    }

    private static TaskNoteVO noteView(long taskId, NoteRow row) {
        return new TaskNoteVO(Long.toString(taskId), row.stageName().isEmpty() ? null : row.stageName(),
            row.kind(), row.content(), Instant.ofEpochMilli(row.updatedAt()).atOffset(ZoneOffset.UTC));
    }

    private static String normalizedStage(String stageName) {
        if (stageName == null) {
            return null;
        }
        String stage = stageName.strip();
        if (stage.isEmpty()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请输入内部阶段名称");
        }
        return stage;
    }

    private static void requireDependencyReason(String reason) {
        if (reason == null || !DEPENDENCY_REASON_TEXT.matcher(reason).find()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED,
                "请说明该前置任务为什么阻塞开工");
        }
    }

    private static BusinessException graphInvalid(GraphViolation.Relation relation, GraphViolation.Kind kind,
        List<Long> path) {
        GraphViolation violation = new GraphViolation(relation, kind, path.stream().map(String::valueOf).toList());
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
            "任务父子或依赖关系不合法", problem -> problem.setGraphViolation(violation));
    }

    private static boolean present(JsonNullable<?> value) {
        return value != null && value.isPresent();
    }

    private static BusinessException locked(String field) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, "当前任务状态已锁定该字段",
            problem -> problem.setFieldErrors(List.of(new FieldError(field, "字段已锁定"))));
    }

    private static Long refId(String value) {
        return value == null ? null : id(value, ProblemCode.REFERENCE_INVALID);
    }

    private static long id(String value, ProblemCode code) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw invalid(code, "引用的标识无效");
        }
    }

    private static BusinessException invalid(ProblemCode code, String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, code, detail);
    }

    private record ParentChange(long taskId, Long parentId) {
    }

    private record RelationEdits(Long parent, List<TaskDependency> oldEdges, List<TaskDependencyDTO> nextEdges) {
        boolean addsDependency() {
            Set<String> previousTargets = oldEdges.stream().map(edge -> Long.toString(edge.dependsOnTaskId()))
                .collect(Collectors.toSet());
            return nextEdges.stream().anyMatch(edge -> !previousTargets.contains(edge.dependsOnTaskId()));
        }
    }

    public record NestedTask(long taskId, CreateTaskDTO request) {
    }
}
