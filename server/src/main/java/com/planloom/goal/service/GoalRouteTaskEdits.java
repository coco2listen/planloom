package com.planloom.goal.service;

import com.planloom.goal.model.dto.RouteEditDTO;
import com.planloom.goal.model.dto.RouteEditDTO.AddTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.CancelTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.NewTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.TaskScopeDTO;
import com.planloom.goal.model.dto.RouteEditDTO.UpdateTaskScopeDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.TaskAttributionDTO;
import com.planloom.task.model.dto.UpdateTaskDetailsDTO;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.RouteTaskFacts;
import com.planloom.task.service.TaskService;
import com.planloom.task.service.TaskService.NestedTask;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GoalRouteTaskEdits {
    private final TaskQueryService queries;
    private final TaskService tasks;

    public Runnable prepare(Goal goal, List<RouteEditDTO> edits, Map<String, Long> newIds, Instant now) {
        List<Runnable> writes = new ArrayList<>();
        List<NestedTask> additions = new ArrayList<>();
        Set<Long> changed = new HashSet<>();
        Set<Long> cancellations = edits.stream().filter(CancelTaskDTO.class::isInstance).map(CancelTaskDTO.class::cast)
            .map(edit -> GoalChangeSupport.id(edit.cancelTask().taskId())).collect(Collectors.toSet());
        for (RouteEditDTO edit : edits) {
            switch (edit) {
                case AddTaskDTO add: {
                    NewTaskDTO input = add.addTask();
                    long id = newIds.get(input.clientRef());
                    RouteTaskFacts parent = null;
                    if (input.parentTaskId() != null) {
                        long parentId = GoalChangeSupport.id(input.parentTaskId());
                        parent = current(goal, parentId, false);
                        if (cancellations.contains(parentId) || !parent.cancellable()) {
                            throw GoalChangeSupport.invalidReference("新子任务的父任务必须是未归档的待办或暂停任务");
                        }
                    }
                    List<TaskAttributionDTO> attributions = parent == null
                        ? List.of(new TaskAttributionDTO(Long.toString(goal.id()), null, null)) : List.of();
                    CreateTaskDTO task =
                        CreateTaskDTO.builder().name(input.name()).executionScope(input.executionScope())
                            .completionCriteria(input.completionCriteria()).parentTaskId(input.parentTaskId())
                            .attributions(attributions).build();
                    additions.add(new NestedTask(id, task));
                    break;
                }
                case UpdateTaskScopeDTO update: {
                    TaskScopeDTO input = update.updateTaskScope();
                    edited(goal, input.taskId(), changed, false);
                    if (!present(input.executionScope()) && !present(input.completionCriteria())) {
                        throw GoalChangeSupport.invalidReference("任务范围修订需要明确指定范围或完成标准");
                    }
                    UpdateTaskDetailsDTO patch = UpdateTaskDetailsDTO.builder().executionScope(input.executionScope())
                        .completionCriteria(input.completionCriteria()).build();
                    writes.add(tasks.prepareRouteScope(GoalChangeSupport.id(input.taskId()), patch, now));
                    break;
                }
                case CancelTaskDTO cancel: {
                    long id = GoalChangeSupport.id(cancel.cancelTask().taskId());
                    edited(goal, cancel.cancelTask().taskId(), changed, true);
                    writes.add(tasks.prepareRouteCancellation(id, now));
                    break;
                }
                default:
                    break;
            }
        }
        return () -> {
            if (!additions.isEmpty()) {
                tasks.createNested(additions, now);
            }
            writes.forEach(Runnable::run);
        };
    }

    private void edited(Goal goal, String value, Set<Long> changed, boolean cancellation) {
        long id = GoalChangeSupport.id(value);
        if (!changed.add(id)) {
            throw GoalChangeSupport.invalidReference("同一组路线修改不可重复编辑或取消同一任务");
        }
        current(goal, id, cancellation);
    }

    private RouteTaskFacts current(Goal goal, long id, boolean cancellation) {
        RouteTaskFacts task = queries.routeTask(id, cancellation);
        if (task.affectedGoals().stream().noneMatch(ref -> GoalChangeSupport.id(ref.id()) == goal.id())) {
            throw GoalChangeSupport.invalidReference("所选任务不归属本路线的目标");
        }
        return task;
    }

    private static boolean present(JsonNullable<String> value) {
        return value != null && value.isPresent();
    }

}
