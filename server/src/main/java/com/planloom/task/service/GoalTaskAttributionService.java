package com.planloom.task.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.task.mapper.TaskGoalLinkMapper;
import com.planloom.task.mapper.TaskGoalPeriodMapper;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.dto.TaskAttributionDTO;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.model.entity.TaskGoalPeriod;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 目标永久删除时解除任务归属及历史区间。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class GoalTaskAttributionService {
    private final TaskMapper tasks;
    private final TaskGoalLinkMapper links;
    private final TaskGoalPeriodMapper periods;
    private final AuditService audit;

    /**
     * @param goalId 待删除的目标
     * @return 当前归属的根任务及其完整归属
     */
    public List<AffectedTask> affected(long goalId) {
        List<Long> ids = links.selectList(Wrappers.<TaskGoalLink>query().eq("goal_id", goalId).orderByAsc("task_id"))
            .stream().map(TaskGoalLink::taskId).toList();
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, List<TaskGoalLink>> all = links.selectList(Wrappers.<TaskGoalLink>query()
            .in("task_id", ids).orderByAsc("task_id", "goal_id")).stream()
            .collect(Collectors.groupingBy(TaskGoalLink::taskId));
        return tasks.selectList(Wrappers.<Task>query().in("id", ids).orderByAsc("id")).stream()
            .map(task -> new AffectedTask(task.id(), task.name(), task.version(), all.get(task.id()))).toList();
    }

    /**
     * @param goalId 待删除的目标
     * @return 随目标永久删除的归属区间
     */
    public List<TaskGoalPeriod> periodsForGoal(long goalId) {
        return periods.selectList(Wrappers.<TaskGoalPeriod>query().eq("goal_id", goalId).orderByAsc("id"));
    }

    /**
     * @param goalId 待删除的目标
     * @param operation 删除操作
     * @param now 操作时刻
     */
    public void detach(long goalId, long operation, Instant now) {
        List<AffectedTask> affected = affected(goalId);
        links.delete(Wrappers.<TaskGoalLink>query().eq("goal_id", goalId));
        periods.delete(Wrappers.<TaskGoalPeriod>query().eq("goal_id", goalId));
        for (AffectedTask task : affected) {
            long version = task.version() + 1;
            tasks.update(Wrappers.<Task>update().eq("id", task.id())
                .set("version", version).set("updated_at", now.toEpochMilli()));
            List<TaskAttributionDTO> before = task.links().stream().map(GoalTaskAttributionService::value).toList();
            List<TaskAttributionDTO> after = task.links().stream().filter(link -> link.goalId() != goalId)
                .map(GoalTaskAttributionService::value).toList();
            audit.revision(operation, "TASK", task.id(), version, "attributions", before, after);
        }
    }

    private static TaskAttributionDTO value(TaskGoalLink link) {
        return new TaskAttributionDTO(Long.toString(link.goalId()), id(link.phaseId()), id(link.milestoneId()));
    }

    private static String id(Long id) {
        return id == null ? null : id.toString();
    }

    /** 删除目标会改变当前归属的任务。 */
    public record AffectedTask(long id, String name, long version, List<TaskGoalLink> links) {
    }
}
