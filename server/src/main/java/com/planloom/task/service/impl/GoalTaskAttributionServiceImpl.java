package com.planloom.task.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.DeletionBlockerVO.TaskDependencyDeletionReferenceVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.task.mapper.TaskGoalLinkMapper;
import com.planloom.task.mapper.TaskGoalPeriodMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.dto.TaskAttributionDTO;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.model.entity.TaskGoalPeriod;
import com.planloom.task.service.GoalTaskAttributionService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import static com.planloom.goal.service.GoalChangeSupport.ref;

/**
 * 目标软删除时处理专属任务与共享归属。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class GoalTaskAttributionServiceImpl implements GoalTaskAttributionService {
    private final TaskMapper tasks;
    private final TaskGoalLinkMapper links;
    private final TaskGoalPeriodMapper periods;
    private final AuditService audit;

    @Override
    public List<AffectedTask> affected(long goalId) {
        List<Long> ids = links.selectList(Wrappers.<TaskGoalLink>query().eq("goal_id", goalId).orderByAsc("task_id"))
            .stream().map(TaskGoalLink::taskId).toList();
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, List<TaskGoalLink>> all = links.selectList(Wrappers.<TaskGoalLink>query()
            .in("task_id", ids).orderByAsc("task_id", "goal_id")).stream()
            .collect(Collectors.groupingBy(TaskGoalLink::taskId));
        return tasks.selectList(Wrappers.<Task>query().isNull("deleted_at").in("id", ids).orderByAsc("id")).stream()
            .map(task -> new AffectedTask(task.id(), task.name(), task.version(), all.get(task.id()))).toList();
    }

    @Override
    public List<AffectedTask> withDescendants(List<AffectedTask> roots) {
        if (roots.isEmpty()) {
            return List.of();
        }
        Map<Long, List<TaskGoalLink>> linksByRoot =
            roots.stream().collect(Collectors.toMap(AffectedTask::id, AffectedTask::links));
        return tasks.rootedTasks(linksByRoot.keySet().toString()).stream()
            .map(task -> new AffectedTask(task.id(), task.name(), task.version(), linksByRoot.get(task.rootId())))
            .toList();
    }

    @Override
    public List<TaskDependencyDeletionReferenceVO> externalDependencies(List<AffectedTask> exclusiveTasks) {
        if (exclusiveTasks.isEmpty()) {
            return List.of();
        }
        Map<Long, String> names =
            exclusiveTasks.stream().collect(Collectors.toMap(AffectedTask::id, AffectedTask::name));
        return tasks.incomingDependencies(names.keySet().toString()).stream()
            .map(row -> new TaskDependencyDeletionReferenceVO(
                ref(RefTargetType.TASK, row.taskId(), names.get(row.taskId())),
                ref(RefTargetType.TASK, row.dependentId(), row.dependentName())))
            .toList();
    }

    @Override
    public List<TaskGoalPeriod> periodsForGoal(long goalId) {
        return periods.selectList(Wrappers.<TaskGoalPeriod>query().eq("goal_id", goalId).orderByAsc("id"));
    }

    @Override
    public void deleteForGoal(long goalId, List<AffectedTask> exclusive, List<AffectedTask> shared,
        long operation, Instant now) {
        long time = now.toEpochMilli();
        links.delete(Wrappers.<TaskGoalLink>query().eq("goal_id", goalId));
        // 同一时刻建立及解除的归属没有有效区间。
        periods.delete(Wrappers.<TaskGoalPeriod>query().eq("goal_id", goalId)
            .isNull("valid_to_at").eq("valid_from_at", time));
        periods.update(Wrappers.<TaskGoalPeriod>update().eq("goal_id", goalId)
            .isNull("valid_to_at").lt("valid_from_at", time).set("valid_to_at", time));
        if (!exclusive.isEmpty()) {
            List<Long> ids = exclusive.stream().map(AffectedTask::id).toList();
            tasks.update(Wrappers.<Task>update().apply("id IN (SELECT value FROM json_each({0}))", ids.toString())
                .set("deleted_at", time).set("updated_at", time).setSql("version = version + 1"));
            for (AffectedTask task : exclusive) {
                audit.recordSoftDeletion(operation, "TASK", task.id(), goalId, now);
            }
        }
        for (AffectedTask task : shared) {
            long version = task.version() + 1;
            tasks.update(Wrappers.<Task>update().eq("id", task.id())
                .set("version", version).set("updated_at", now.toEpochMilli()));
            List<TaskAttributionDTO> before = task.links().stream().map(GoalTaskAttributionServiceImpl::value).toList();
            List<TaskAttributionDTO> after = task.links().stream().filter(link -> link.goalId() != goalId)
                .map(GoalTaskAttributionServiceImpl::value).toList();
            audit.revision(operation, "TASK", task.id(), version, "attributions", before, after);
        }
    }

    private static TaskAttributionDTO value(TaskGoalLink link) {
        return new TaskAttributionDTO(Long.toString(link.goalId()), id(link.phaseId()), id(link.milestoneId()));
    }

    private static String id(Long id) {
        return id == null ? null : id.toString();
    }

}
