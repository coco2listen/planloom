package com.planloom.task.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.mapper.GoalAttributionMapper.GoalRow;
import com.planloom.goal.mapper.GoalAttributionMapper.MilestoneRow;
import com.planloom.goal.mapper.GoalAttributionMapper.PhaseRow;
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
import com.planloom.task.model.dto.CreateIndependentTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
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

    private final TaskMapper tasks;
    private final TaskGoalLinkMapper links;
    private final TaskGoalPeriodMapper periods;
    private final TaskGraphService graph;
    private final TaskQueryService queries;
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
    public TaskVO createIndependent(CreateIndependentTaskDTO request, String key) {
        CreateTaskDTO task = CreateTaskDTO.builder().name(request.name()).activityTagId(request.activityTagId())
            .priority(request.priority()).dueDate(request.dueDate()).estimatedMinutes(request.estimatedMinutes())
            .completionCriteria(request.completionCriteria()).build();
        return createOne(task, request, key, "createIndependentTask", false);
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
            for (TaskDependencyDTO dependency : task.dependencies()) {
                long target = id(dependency.dependsOnTaskId(), ProblemCode.REFERENCE_INVALID);
                if (!targets.add(target)) {
                    throw invalid(ProblemCode.REFERENCE_INVALID, "同一任务不可重复指定依赖目标");
                }
                existingReferences.add(target);
                dependencies.add(new TaskDependency(nested.taskId(), target, dependency.unmetReason(),
                    dependency.unmetReason() == null ? null : time, time));
            }
            attributions.addAll(task.attributions());
        }

        existingReferences.removeAll(allowedIds);
        if (!existingReferences.isEmpty()
            && tasks.countReferences(existingReferences.toString()) != existingReferences.size()) {
            throw invalid(ProblemCode.REFERENCE_INVALID, "父任务或依赖任务不存在");
        }
        validateActivityTags(activityTagIds);
        References references = goals.references(attributionIds(attributions, TaskAttributionDTO::goalId),
            attributionIds(attributions, TaskAttributionDTO::phaseId),
            attributionIds(attributions, TaskAttributionDTO::milestoneId));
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
            TaskStatus.TODO, null, null, null, 0, time, time);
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
            links.insert(new TaskGoalLink(nextId(attribution), nested.taskId(),
                id(attribution.goalId(), ProblemCode.ATTRIBUTION_INVALID), optionalAttributionId(attribution.phaseId()),
                optionalAttributionId(attribution.milestoneId()), 0, time, time));
        }
    }

    private void savePeriods(List<NestedTask> input, long time) {
        Set<Long> ids = input.stream().map(NestedTask::taskId).collect(Collectors.toSet());
        Map<Long, Long> rootIds = tasks.hierarchy().stream().filter(row -> ids.contains(row.taskId()))
            .collect(Collectors.toMap(HierarchyRow::taskId, HierarchyRow::rootId));
        Set<Long> roots = new HashSet<>(rootIds.values());
        Map<Long, List<TaskGoalLink>> rootLinks = links.selectList(Wrappers.<TaskGoalLink>query()
            .in("task_id", roots)).stream().collect(Collectors.groupingBy(TaskGoalLink::taskId));
        for (NestedTask nested : input) {
            for (TaskGoalLink link : rootLinks.getOrDefault(rootIds.get(nested.taskId()), List.of())) {
                periods.insert(new TaskGoalPeriod(nextId(link), nested.taskId(), link.goalId(), time, null));
            }
        }
    }

    private void auditInitialFields(NestedTask nested, long operation) {
        long id = nested.taskId();
        CreateTaskDTO task = nested.request();
        initial(operation, id, "name", task.name());
        initial(operation, id, "description", task.description());
        initial(operation, id, "activityTag", task.activityTagId());
        initial(operation, id, "priority", Objects.requireNonNullElse(task.priority(), Priority.MEDIUM));
        initial(operation, id, "dueDate", task.dueDate());
        initial(operation, id, "estimatedMinutes", task.estimatedMinutes());
        initial(operation, id, "completionCriteria", task.completionCriteria());
        initial(operation, id, "executionScope", task.executionScope());
        initial(operation, id, "materials", task.materials());
        initial(operation, id, "steps", task.steps());
        initial(operation, id, "needsReview", task.needsReview());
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
