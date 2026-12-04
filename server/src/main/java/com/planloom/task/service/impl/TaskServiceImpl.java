package com.planloom.task.service.impl;

import com.planloom.pendingchange.service.PendingChangeService;
import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.FieldValue.DependencyValue;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.task.model.dto.UpdateTaskAttributionsDTO;
import com.planloom.task.model.dto.UpdateTaskDTO;
import com.planloom.task.model.dto.UpdateTaskDetailsDTO;
import com.planloom.task.model.enums.TaskAction;
import com.planloom.task.model.enums.TaskField;
import com.planloom.task.model.vo.TaskDetailVO;
import com.planloom.task.model.dto.TaskExecutionFactSearchDTO;
import com.planloom.task.model.vo.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskExecutionHistoryPageVO;
import com.planloom.audit.service.FieldEdits;
import java.util.function.LongConsumer;
import java.util.Collection;
import java.util.Comparator;
import org.openapitools.jackson.nullable.JsonNullable;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService.MilestoneRow;
import com.planloom.goal.service.GoalAttributionService.PhaseRow;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.service.GoalAttributionService;
import com.planloom.goal.service.GoalAttributionService.References;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.mapper.TaskGoalLinkMapper;
import com.planloom.task.mapper.TaskGoalPeriodMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.mapper.TaskMapper.HierarchyRow;
import com.planloom.task.model.dto.CreateRootTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.CreateTaskDependencyDTO;
import com.planloom.task.model.dto.TaskAttributionDTO;
import com.planloom.task.model.dto.TaskDependencyDTO;
import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskDependency;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.model.entity.TaskGoalPeriod;
import com.planloom.task.model.enums.TaskStatus;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.task.service.TaskGraphService;
import com.planloom.task.service.TaskGraphService.ParentChange;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 统一创建任务、校验整批关系并记录初始归属区间。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class TaskServiceImpl implements TaskService {
    /** 审计中的任务对象类型。 */
    private static final String TASK = "TASK";
    /** 审计和版本合并使用的整组归属字段。 */
    private static final String ATTRIBUTIONS = "attributions";
    /** 与 OpenAPI、MCP 一致，排除 Unicode 空白、C0/C1 控制符和 BOM。 */
    private static final Pattern DEPENDENCY_REASON_TEXT = Pattern.compile(
        "[^\\u0000-\\u0020\\u007f-\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]");

    private final TaskMapper tasks;
    private final TaskGoalLinkMapper links;
    private final TaskGoalPeriodMapper periods;
    private final TaskGraphService graph;
    private final TaskQueryService queries;
    private final PendingChangeService pending;
    private final GoalAttributionService goals;
    private final ScheduleService schedule;
    private final AuditService audit;
    private final BusinessDayService businessDays;
    private final IdentifierGenerator identifiers;
    private final Clock clock;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO create(CreateTaskDTO request, String key) {
        return createOne(request, request, key, "createTask", true);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO createRoot(CreateRootTaskDTO request, String key) {
        CreateTaskDTO task = CreateTaskDTO.builder().name(request.name()).activityTagId(request.activityTagId())
            .priority(request.priority()).dueDate(request.dueDate()).estimatedMinutes(request.estimatedMinutes())
            .completionCriteria(request.completionCriteria()).executionScope(request.executionScope())
            .attributions(request.attributions()).build();
        return createOne(task, request, key, "createTask", false);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void createNested(List<NestedTask> input, long operation, Instant now) {
        if (input.isEmpty()) {
            return;
        }

        long time = now.toEpochMilli();
        Set<Long> allowedIds = input.stream().map(NestedTask::taskId).collect(Collectors.toCollection(HashSet::new));
        Set<Long> existingReferences = new HashSet<>();
        Set<Long> activityTagIds = new HashSet<>();
        List<TaskAttributionDTO> attributions = new ArrayList<>();
        List<ParentChange> parents = new ArrayList<>();
        List<TaskDependency> dependencies = new ArrayList<>();
        for (NestedTask nested : input) {
            CreateTaskDTO task = nested.request();
            Long parent = refId(task.parentTaskId());
            if (parent != null) {
                if (!task.attributions().isEmpty()) {
                    throw invalid(ProblemCode.ATTRIBUTION_INVALID, "子任务沿用根任务归属");
                }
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
            attributions.addAll(task.attributions());
        }

        existingReferences.removeAll(allowedIds);
        if (!existingReferences.isEmpty()
            && tasks.countReferences(existingReferences.toString()) != existingReferences.size()) {
            throw invalid(ProblemCode.REFERENCE_INVALID, "父任务或依赖任务不存在");
        }
        validateActivityTags(activityTagIds);
        References references = attributionReferences(attributions);
        for (NestedTask nested : input) {
            validateAttributions(nested.request().attributions(), references);
            tasks.insert(newTask(nested, time));
        }
        graph.apply(parents, dependencies, Set.of());
        for (NestedTask nested : input) {
            saveAttributions(nested, time);
            auditInitialFields(nested, operation);
        }
        savePeriods(input, time);
    }

    @Override
    public TaskListVO list(TaskListQueryDTO query) {
        return queries.list(query);
    }

    @Override
    @Transactional(readOnly = true)
    public TaskDetailVO detail(long id, boolean mcp) {
        return queries.detail(id, mcp, pending.forTask(id, mcp));
    }

    @Override
    public TaskExecutionHistoryPageVO executionHistory(long taskId, String before, int limit) {
        return queries.executionHistory(taskId, before, limit);
    }

    @Override
    public TaskExecutionFactsPageVO searchExecutionFacts(long taskId, TaskExecutionFactSearchDTO query) {
        return queries.searchExecutionFacts(taskId, query);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Receipt<TaskVO> update(long id, UpdateTaskDTO request, String key) {
        return edit(id, request.details(), request, key);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Receipt<TaskVO> updateDetails(long id, UpdateTaskDetailsDTO request, String key) {
        return edit(id, request, null, key);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO updateAttributions(long id, UpdateTaskAttributionsDTO request, String key) {
        String operationName = "updateTaskAttributions";
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        Replay<TaskVO> replay = audit.replay(key, operationName, true, request, id,
            saved -> queries.view(saved.resourceId(), today, true));
        if (replay != null) {
            return replay.body();
        }
        Task task = requireTask(id);
        if (task.archivedAt() != null) {
            throw locked("status");
        }
        if (task.parentId() != null) {
            throw invalid(ProblemCode.ATTRIBUTION_INVALID, "子任务继承根任务归属");
        }

        List<TaskGoalLink> current = rootLinks(id);
        List<TaskAttributionDTO> proposed = request.attributions().stream().map(TaskServiceImpl::normalizeAttribution)
            .sorted(Comparator.comparingLong(value -> Long.parseLong(value.goalId()))).toList();
        Set<Long> goalIds = attributionIds(proposed, TaskAttributionDTO::goalId);
        if (goalIds.size() != proposed.size()) {
            throw invalid(ProblemCode.ATTRIBUTION_INVALID, "同一任务不可重复指定目标归属");
        }
        List<TaskAttributionDTO> previous = current.stream().map(TaskServiceImpl::attributionValue).toList();
        List<TaskAttributionDTO> addedOrChanged = proposed.stream().filter(value -> !previous.contains(value)).toList();
        References references = attributionReferences(proposed);
        requireGoalAttribution(references.goals().keySet());
        validateAttributions(addedOrChanged, references);
        FieldEdits edits = new FieldEdits();
        submitAttributions(edits, previous, proposed);
        edits.check(audit, TASK, id, task.version(), request.baseVersion());

        long operation = audit.operation(operationName, true, now);
        if (edits.changed()) {
            long time = now.toEpochMilli();
            long version = task.version() + 1;
            replaceLinks(id, current, addedOrChanged, goalIds, time);
            updatePeriods(tasks.subtree(id), goalIds, time);
            tasks.update(Wrappers.<Task>update().eq("id", id).set("version", version).set("updated_at", time));
            edits.revise(audit, operation, TASK, id, version);
        }
        audit.record(key, operationName, true, request, id, HttpStatus.OK.value(), TASK, id, operation, now);
        return queries.view(id, today, true);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskVO transition(long id, TaskAction action, VersionedActionDTO request, String key, boolean mcp) {
        String operationName = switch (action) {
            case PAUSE -> "pauseTask";
            case RESUME -> "resumeTask";
            case CANCEL -> "cancelTask";
            case RESTORE -> "restoreTask";
            default -> throw new IllegalArgumentException("不支持的任务状态动作");
        };
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        Replay<TaskVO> replay = audit.replay(key, operationName, mcp, request, id,
            saved -> queries.view(saved.resourceId(), today, mcp));
        if (replay != null) {
            return replay.body();
        }
        Task task = requireTask(id);
        TaskStatus next = requireTransition(task, action);
        if (request.baseVersion() != task.version()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "任务已更新，请刷新后重试",
                problem -> problem.setVersionConflict(
                    new VersionConflict(task.version(), VersionConflict.OperationEnum.MODIFY, List.of())));
        }
        long operation = audit.operation(operationName, mcp, now);
        writeStatus(task, next, operation, now);
        audit.record(key, operationName, mcp, request, id, HttpStatus.OK.value(), TASK, id, operation, now);
        return queries.view(id, today, mcp);
    }

    @Override
    public LongConsumer prepareRouteScope(long taskId, UpdateTaskDetailsDTO request, Instant now) {
        Task task = requireTask(taskId);
        if (task.archivedAt() != null) {
            throw locked("status");
        }
        FieldEdits edits = new FieldEdits();
        UpdateWrapper<Task> fields = editDetails(request, task, edits);
        edits.requireSubmitted();
        return operation -> {
            if (edits.changed()) {
                long version = writeDetails(task, fields, now);
                edits.revise(audit, operation, TASK, task.id(), version);
            }
        };
    }

    @Override
    public LongConsumer prepareRouteCancellation(long taskId, Instant now) {
        Task task = requireTask(taskId);
        TaskStatus next = requireTransition(task, TaskAction.CANCEL);
        return operation -> writeStatus(task, next, operation, now);
    }

    private static TaskStatus requireTransition(Task task, TaskAction action) {
        TaskStatus next = task.archivedAt() == null ? action.transitionFrom(task.status()) : null;
        if (next == null) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                "当前状态不允许此操作");
        }
        return next;
    }

    private void writeStatus(Task task, TaskStatus next, long operation, Instant now) {
        long version = task.version() + 1;
        tasks.update(Wrappers.<Task>update().eq("id", task.id()).set("status", next.name())
            .set("version", version).set("updated_at", now.toEpochMilli()));
        audit.revision(operation, TASK, task.id(), version, "status", task.status(), next);
    }

    private long writeDetails(Task task, UpdateWrapper<Task> fields, Instant now) {
        long version = task.version() + 1;
        tasks.update(fields.eq("id", task.id()).set("version", version).set("updated_at", now.toEpochMilli()));
        return version;
    }

    private Receipt<TaskVO> edit(long id, UpdateTaskDetailsDTO input, UpdateTaskDTO relations, String key) {
        boolean mcp = relations != null;
        String operationName = mcp ? "updateTask" : "updateTaskDetails";
        Object request = mcp ? relations : input;
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        Replay<Receipt<TaskVO>> replay = audit.replay(key, operationName, mcp, request, id,
            saved -> new Receipt<>(saved.operationId(), queries.view(saved.resourceId(), today, mcp)));
        if (replay != null) {
            return replay.body();
        }
        Task task = requireTask(id);
        if (task.archivedAt() != null) {
            throw locked("status");
        }
        FieldEdits attributes = new FieldEdits();
        UpdateWrapper<Task> fields = editDetails(input, task, attributes);
        FieldEdits structure = new FieldEdits();
        RelationEdits graphEdits = null;
        boolean parentSubmitted = mcp && present(relations.parentTaskId());
        boolean dependenciesSubmitted = mcp && relations.dependencies() != null;
        if (parentSubmitted || dependenciesSubmitted) {
            if (relations.baseVersion() == null) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED,
                    "修改父任务或依赖需要提交 baseVersion");
            }
            graphEdits = editRelations(relations, task, structure);
            structure.check(audit, TASK, id, task.version(), relations.baseVersion());
        } else {
            attributes.requireSubmitted();
        }

        long operation = audit.operation(operationName, mcp, now);
        if (attributes.changed() || structure.changed()) {
            if (structure.changed()) {
                applyRelations(task, graphEdits, structure, now.toEpochMilli());
            }
            long version = writeDetails(task, fields, now);
            attributes.revise(audit, operation, TASK, id, version);
            structure.revise(audit, operation, TASK, id, version);
        }
        audit.record(key, operationName, mcp, request, id, HttpStatus.OK.value(), TASK, id, operation, now);
        return new Receipt<>(operation, queries.view(id, today, mcp));
    }

    private UpdateWrapper<Task> editDetails(UpdateTaskDetailsDTO input, Task task, FieldEdits edits) {
        String name = edits.submit(TaskField.NAME.getEditName(), task.name(), input.name());
        String description =
            edits.submitNullable(TaskField.DESCRIPTION.getEditName(), task.description(), input.description());
        Long activityTagId = task.activityTagId();
        if (input.activityTagId() != null) {
            long proposed = id(input.activityTagId(), ProblemCode.ACTIVITY_TAG_UNAVAILABLE);
            validateActivityTags(Set.of(proposed));
            activityTagId = edits.submitNullable(TaskField.ACTIVITY_TAG.getEditName(), task.activityTagId(),
                JsonNullable.of(proposed),
                value -> FieldValue.reference(tagReference(value)), Object::toString);
        }
        Priority priority = edits.submit(TaskField.PRIORITY.getEditName(), task.priority(), input.priority());
        LocalDate dueDate = edits.submitNullable(TaskField.DUE_DATE.getEditName(), task.dueDate(), input.dueDate());
        Integer estimate = edits.submitNullable(TaskField.ESTIMATED_MINUTES.getEditName(), task.estimatedMinutes(),
            input.estimatedMinutes());
        String criteria =
            edits.submitNullable(TaskField.COMPLETION_CRITERIA.getEditName(), task.completionCriteria(),
                input.completionCriteria());
        String scope = edits.submitNullable(TaskField.EXECUTION_SCOPE.getEditName(), task.executionScope(),
            input.executionScope());
        String waitingFor = edits.submitNullable(TaskField.WAITING_FOR.getEditName(), task.waitingFor(),
            input.waitingFor());
        String materials = edits.submitNullable(TaskField.MATERIALS.getEditName(), task.materials(), input.materials());
        String steps = edits.submitNullable(TaskField.STEPS.getEditName(), task.steps(), input.steps());
        boolean needsReview =
            edits.submit(TaskField.NEEDS_REVIEW.getEditName(), task.needsReview(), input.needsReview());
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
        List<TaskGoalLink> cleared = List.of();
        if (present(request.parentTaskId())) {
            Long proposed = refId(request.parentTaskId().get());
            if (proposed != null && tasks.selectActiveById(proposed) == null) {
                throw invalid(ProblemCode.REFERENCE_INVALID, "父任务不存在");
            }
            parent = edits.submitNullable("parent", parent, JsonNullable.of(proposed),
                value -> FieldValue.reference(taskReference(value)), Object::toString);
            if (parent != null && task.parentId() == null) {
                cleared = rootLinks(task.id());
                if (!cleared.isEmpty() && !Boolean.TRUE.equals(request.clearOwnAttributions())) {
                    throw invalid(ProblemCode.ATTRIBUTION_INVALID, "设置父任务前必须明确清除自身归属");
                }
                if (!cleared.isEmpty()) {
                    submitAttributions(edits, cleared.stream().map(TaskServiceImpl::attributionValue).toList(),
                        List.of());
                }
            }
        }
        List<TaskDependency> oldEdges = request.dependencies() == null ? List.of() : tasks.dependencies(task.id());
        List<TaskDependencyDTO> nextEdges = request.dependencies() == null ? List.of()
            : editDependencies(request.dependencies(), oldEdges, edits);
        return new RelationEdits(parent, cleared, oldEdges, nextEdges);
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
        }).sorted(Comparator.comparingLong(edge -> Long.parseLong(edge.dependsOnTaskId()))).toList();
        if (!targets.isEmpty() && tasks.countReferences(targets.toString()) != targets.size()) {
            throw invalid(ProblemCode.REFERENCE_INVALID, "依赖任务不存在");
        }
        List<TaskDependencyDTO> previous = oldEdges.stream()
            .map(edge -> new TaskDependencyDTO(Long.toString(edge.dependsOnTaskId()), edge.unmetReason())).toList();
        return edits.submitNullable("dependencies", previous, JsonNullable.of(normalized),
            value -> FieldValue.dependencies(value.stream().map(edge -> new DependencyValue(
                taskReference(Long.parseLong(edge.dependsOnTaskId())), edge.unmetReason())).toList()));
    }

    private static void requireDependencyReason(String reason) {
        if (reason == null || !DEPENDENCY_REASON_TEXT.matcher(reason).find()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED,
                "请说明该前置任务为什么阻塞开工");
        }
    }

    private void applyRelations(Task task, RelationEdits changes, FieldEdits edits, long time) {
        long id = task.id();
        List<ParentChange> parents = edits.changed("parent")
            ? List.of(new ParentChange(id, changes.parent())) : List.of();
        boolean replace = edits.changed("dependencies");
        Map<Long, TaskDependency> oldEdges = changes.oldEdges().stream()
            .collect(Collectors.toMap(TaskDependency::dependsOnTaskId, Function.identity()));
        List<TaskDependency> edges = replace
            ? changes.nextEdges().stream()
                .map(edge -> dependency(id, edge, oldEdges.get(Long.parseLong(edge.dependsOnTaskId())), time)).toList()
            : List.of();
        graph.apply(parents, edges, replace ? Set.of(id) : Set.of());
        if (!parents.isEmpty()) {
            changes.cleared().forEach(link -> links.deleteById(link.id()));
            long root = tasks.ancestors(id).getLast().id();
            Set<Long> inherited = rootLinks(root).stream().map(TaskGoalLink::goalId).collect(Collectors.toSet());
            Set<Long> effective = goals.references(inherited, Set.of(), Set.of()).goals().keySet();
            requireGoalAttribution(effective);
            updatePeriods(tasks.subtree(id), effective, time);
        }
    }

    private static TaskDependency dependency(long source, TaskDependencyDTO edge, TaskDependency previous, long time) {
        if (previous != null && Objects.equals(previous.unmetReason(), edge.unmetReason())) {
            return previous;
        }
        Long recordedAt = edge.unmetReason() == null ? null : Long.valueOf(time);
        return new TaskDependency(source, Long.parseLong(edge.dependsOnTaskId()), edge.unmetReason(), recordedAt,
            previous == null ? time : previous.createdAt());
    }

    private void updatePeriods(List<Task> subtree, Set<Long> goalIds, long time) {
        Set<Long> taskIds = subtree.stream().map(Task::id).collect(Collectors.toSet());
        Map<Long, List<TaskGoalPeriod>> openByTask = periods.selectList(Wrappers.<TaskGoalPeriod>query()
            .in("task_id", taskIds).isNull("valid_to_at")).stream()
            .collect(Collectors.groupingBy(TaskGoalPeriod::taskId));
        for (long taskId : taskIds) {
            Set<Long> retained = new HashSet<>();
            for (TaskGoalPeriod period : openByTask.getOrDefault(taskId, List.of())) {
                if (goalIds.contains(period.goalId())) {
                    retained.add(period.goalId());
                } else if (period.validFromAt() == time) {
                    // 同一毫秒生效的后续变更覆盖空区间。
                    periods.deleteById(period.id());
                } else {
                    periods.update(Wrappers.<TaskGoalPeriod>update().eq("id", period.id()).set("valid_to_at", time));
                }
            }
            for (long goalId : goalIds) {
                if (!retained.contains(goalId)) {
                    periods.insert(new TaskGoalPeriod(nextId(taskId), taskId, goalId, time, null));
                }
            }
        }
    }

    private List<TaskGoalLink> rootLinks(long id) {
        return links.selectList(Wrappers.<TaskGoalLink>query().eq("task_id", id).orderByAsc("goal_id"));
    }

    private static void submitAttributions(FieldEdits edits, List<TaskAttributionDTO> previous,
        List<TaskAttributionDTO> proposed) {
        edits.submitNullable(ATTRIBUTIONS, previous, JsonNullable.of(proposed),
            value -> FieldValue.references(value.stream()
                .map(item -> new PreviewRefVO(RefTargetType.GOAL, item.goalId(), null, false)).toList()));
    }

    private References attributionReferences(List<TaskAttributionDTO> values) {
        return goals.references(attributionIds(values, TaskAttributionDTO::goalId),
            attributionIds(values, TaskAttributionDTO::phaseId),
            attributionIds(values, TaskAttributionDTO::milestoneId));
    }

    private static TaskAttributionDTO normalizeAttribution(TaskAttributionDTO value) {
        return new TaskAttributionDTO(Long.toString(id(value.goalId(), ProblemCode.ATTRIBUTION_INVALID)),
            idText(optionalAttributionId(value.phaseId())), idText(optionalAttributionId(value.milestoneId())));
    }

    private void replaceLinks(long taskId, List<TaskGoalLink> current, List<TaskAttributionDTO> changed,
        Set<Long> goalIds, long time) {
        Map<Long, TaskGoalLink> existing =
            current.stream().collect(Collectors.toMap(TaskGoalLink::goalId, Function.identity()));
        current.stream().filter(link -> !goalIds.contains(link.goalId())).forEach(link -> links.deleteById(link.id()));
        for (TaskAttributionDTO value : changed) {
            TaskGoalLink before = existing.get(Long.parseLong(value.goalId()));
            if (before == null) {
                insertAttribution(taskId, value, time);
            } else {
                links.update(Wrappers.<TaskGoalLink>update().eq("id", before.id())
                    .set("phase_id", optionalAttributionId(value.phaseId()))
                    .set("milestone_id", optionalAttributionId(value.milestoneId()))
                    .set("version", before.version() + 1).set("updated_at", time));
            }
        }
    }

    private static TaskAttributionDTO attributionValue(TaskGoalLink link) {
        return new TaskAttributionDTO(Long.toString(link.goalId()), idText(link.phaseId()), idText(link.milestoneId()));
    }

    private static String idText(Long id) {
        return id == null ? null : id.toString();
    }

    private static boolean present(JsonNullable<?> value) {
        return value != null && value.isPresent();
    }

    private PreviewRefVO taskReference(long id) {
        Task task = tasks.selectActiveById(id);
        return new PreviewRefVO(RefTargetType.TASK, Long.toString(id), task == null ? null : task.name(), task == null);
    }

    private PreviewRefVO tagReference(long id) {
        return new PreviewRefVO(RefTargetType.ACTIVITY_TAG, Long.toString(id),
            schedule.tagRef(Long.toString(id)).name(),
            false);
    }

    private Task requireTask(long id) {
        Task task = tasks.selectActiveById(id);
        if (task == null) {
            if (tasks.wasDeleted(id)) {
                throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "任务已永久删除");
            }
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        return task;
    }

    private static BusinessException locked(String field) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, "当前任务状态已锁定该字段",
            problem -> problem.setFieldErrors(List.of(new FieldError(field, "字段已锁定"))));
    }

    /**
     * 已规范化的任务关系变更。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record RelationEdits(Long parent, List<TaskGoalLink> cleared, List<TaskDependency> oldEdges,
        List<TaskDependencyDTO> nextEdges) {
    }

    private TaskVO createOne(CreateTaskDTO task, Object request, String key, String operationId, boolean mcp) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        Replay<TaskVO> replay = audit.replay(key, operationId, mcp, request, null,
            saved -> queries.view(saved.resourceId(), today, mcp));
        if (replay != null) {
            return replay.body();
        }
        long id = nextId(task);
        long operation = audit.operation(operationId, mcp, now);
        createNested(List.of(new NestedTask(id, task)), operation, now);
        audit.record(key, operationId, mcp, request, null, HttpStatus.CREATED.value(), TASK, id, operation, now);
        return queries.view(id, today, mcp);
    }

    private Task newTask(NestedTask nested, long time) {
        CreateTaskDTO input = nested.request();
        return new Task(nested.taskId(), null, input.name(), input.description(),
            input.activityTagId() == null ? null : id(input.activityTagId(), ProblemCode.ACTIVITY_TAG_UNAVAILABLE),
            Objects.requireNonNullElse(input.priority(), Priority.MEDIUM), input.dueDate(), input.estimatedMinutes(),
            input.completionCriteria(), input.executionScope(), input.materials(), input.steps(), input.needsReview(),
            TaskStatus.TODO, null, null, null, 0, time, time, null, null);
    }

    private void validateActivityTags(Set<Long> ids) {
        Map<Long, ActivityTagVO> tags = schedule.tags(ids);
        boolean invalidTag = tags.values().stream()
            .anyMatch(tag -> tag.category() != ActivityTagCategory.TASK || tag.disabledAt() != null);
        if (tags.size() != ids.size() || invalidTag) {
            throw invalid(ProblemCode.ACTIVITY_TAG_UNAVAILABLE, "任务活动标签不存在、已停用或类别不符");
        }
    }

    private void validateAttributions(List<TaskAttributionDTO> attributions, References refs) {
        Set<Long> used = new HashSet<>();
        for (TaskAttributionDTO attribution : attributions) {
            long goalId = id(attribution.goalId(), ProblemCode.ATTRIBUTION_INVALID);
            Long phaseId = optionalAttributionId(attribution.phaseId());
            Long milestoneId = optionalAttributionId(attribution.milestoneId());
            GoalRow goal = refs.goals().get(goalId);
            PhaseRow phase = phaseId == null ? null : refs.phases().get(phaseId);
            MilestoneRow milestone = milestoneId == null ? null : refs.milestones().get(milestoneId);
            boolean validGoal = goal != null && used.add(goalId);
            boolean validPhase = phaseId == null || phase != null && phase.goalId() == goalId;
            boolean validMilestone = milestoneId == null || milestone != null && milestone.goalId() == goalId;
            boolean consistentRoute = phase == null || milestone == null || milestone.phaseId() == null
                || Objects.equals(phaseId, milestone.phaseId());
            if (!validGoal || !validPhase || !validMilestone || !consistentRoute) {
                throw invalid(ProblemCode.ATTRIBUTION_INVALID, "任务归属重复、引用无效或路线不一致");
            }
            if (goal.status() == Status.COMPLETED || goal.status() == Status.CANCELLED) {
                throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.GOAL_STATUS_CONFLICT,
                    "不能将任务归属到已完成或已取消的目标");
            }
        }
    }

    private void saveAttributions(NestedTask nested, long time) {
        for (TaskAttributionDTO attribution : nested.request().attributions()) {
            insertAttribution(nested.taskId(), attribution, time);
        }
    }

    private void insertAttribution(long taskId, TaskAttributionDTO attribution, long time) {
        links.insert(new TaskGoalLink(nextId(attribution), taskId,
            id(attribution.goalId(), ProblemCode.ATTRIBUTION_INVALID), optionalAttributionId(attribution.phaseId()),
            optionalAttributionId(attribution.milestoneId()), 0, time, time));
    }

    private void savePeriods(List<NestedTask> input, long time) {
        Set<Long> ids = input.stream().map(NestedTask::taskId).collect(Collectors.toSet());
        Map<Long, Long> rootIds = tasks.hierarchy().stream().filter(row -> ids.contains(row.taskId()))
            .collect(Collectors.toMap(HierarchyRow::taskId, HierarchyRow::rootId));
        Set<Long> roots = new HashSet<>(rootIds.values());
        Map<Long, List<TaskGoalLink>> rootLinks = links.selectList(Wrappers.<TaskGoalLink>query()
            .in("task_id", roots)).stream().collect(Collectors.groupingBy(TaskGoalLink::taskId));
        Set<Long> linkedGoals = rootLinks.values().stream().flatMap(List::stream)
            .map(TaskGoalLink::goalId).collect(Collectors.toSet());
        Set<Long> effectiveGoals = goals.references(linkedGoals, Set.of(), Set.of()).goals().keySet();
        for (NestedTask nested : input) {
            List<TaskGoalLink> effectiveLinks = rootLinks.getOrDefault(rootIds.get(nested.taskId()), List.of()).stream()
                .filter(link -> effectiveGoals.contains(link.goalId())).toList();
            requireGoalAttribution(effectiveLinks);
            for (TaskGoalLink link : effectiveLinks) {
                periods.insert(new TaskGoalPeriod(nextId(link), nested.taskId(), link.goalId(), time, null));
            }
        }
    }

    private static void requireGoalAttribution(Collection<?> effective) {
        if (effective.isEmpty()) {
            throw invalid(ProblemCode.ATTRIBUTION_INVALID, "根任务至少需要一条有效的目标归属");
        }
    }

    private void auditInitialFields(NestedTask nested, long operation) {
        long id = nested.taskId();
        CreateTaskDTO task = nested.request();
        initial(operation, id, TaskField.NAME.getEditName(), task.name());
        initial(operation, id, TaskField.DESCRIPTION.getEditName(), task.description());
        initial(operation, id, TaskField.ACTIVITY_TAG.getEditName(), task.activityTagId());
        initial(operation, id, TaskField.PRIORITY.getEditName(),
            Objects.requireNonNullElse(task.priority(), Priority.MEDIUM));
        initial(operation, id, TaskField.DUE_DATE.getEditName(), task.dueDate());
        initial(operation, id, TaskField.ESTIMATED_MINUTES.getEditName(), task.estimatedMinutes());
        initial(operation, id, TaskField.COMPLETION_CRITERIA.getEditName(), task.completionCriteria());
        initial(operation, id, TaskField.EXECUTION_SCOPE.getEditName(), task.executionScope());
        initial(operation, id, TaskField.MATERIALS.getEditName(), task.materials());
        initial(operation, id, TaskField.STEPS.getEditName(), task.steps());
        initial(operation, id, TaskField.NEEDS_REVIEW.getEditName(), task.needsReview());
        initial(operation, id, "status", TaskStatus.TODO);
        initial(operation, id, "parent", task.parentTaskId());
        if (!task.dependencies().isEmpty()) {
            initial(operation, id, "dependencies", task.dependencies());
        }
        if (!task.attributions().isEmpty()) {
            initial(operation, id, "attributions", task.attributions());
        }
    }

    private void initial(long operation, long id, String field, Object value) {
        if (value != null) {
            audit.revision(operation, TASK, id, 0, field, null, value);
        }
    }

    private long nextId(Object value) {
        return identifiers.nextId(value).longValue();
    }

    private static Set<Long> attributionIds(List<TaskAttributionDTO> attributions,
        Function<TaskAttributionDTO, String> accessor) {
        return attributions.stream().map(accessor).filter(Objects::nonNull)
            .map(value -> id(value, ProblemCode.ATTRIBUTION_INVALID)).collect(Collectors.toSet());
    }

    private static Long refId(String value) {
        return value == null ? null : id(value, ProblemCode.REFERENCE_INVALID);
    }

    private static Long optionalAttributionId(String value) {
        return value == null ? null : id(value, ProblemCode.ATTRIBUTION_INVALID);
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
}
