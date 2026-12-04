package com.planloom.goal.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.goal.model.dto.RouteEditDTO;
import com.planloom.goal.model.dto.RouteEditDTO.AddTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.CancelTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.NewTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.TaskScopeDTO;
import com.planloom.goal.model.dto.RouteEditDTO.UpdateTaskScopeDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.vo.RouteChangePreviewVO.Kind;
import com.planloom.goal.model.vo.RouteChangePreviewVO.RouteTaskEditVO;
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
import java.util.SortedMap;
import java.util.function.LongConsumer;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 校验同一条路线提议中的任务改动，现有任务的执行、归属和未提交字段继续留在原对象。
 *
 * @author silas
 * @since 2026-12-03
 */
@Service
@RequiredArgsConstructor
public class GoalRouteTaskEdits {
    private final TaskQueryService queries;
    private final TaskService tasks;

    public Prepared prepare(Goal goal, List<RouteEditDTO> edits, Map<String, Long> newIds,
        SortedMap<String, Long> versions, Instant now, boolean reviewing) {
        List<RouteTaskEditVO> previews = new ArrayList<>();
        List<LongConsumer> writes = new ArrayList<>();
        List<NestedTask> additions = new ArrayList<>();
        Set<Long> changed = new HashSet<>();
        Set<Long> cancellations = edits.stream().filter(CancelTaskDTO.class::isInstance).map(CancelTaskDTO.class::cast)
            .map(edit -> GoalChangeSupport.id(edit.cancelTask().taskId())).collect(Collectors.toSet());
        Map<Long, List<PreviewRefVO>> additionsByParent = additionsByParent(edits, newIds);
        for (RouteEditDTO edit : edits) {
            switch (edit) {
                case AddTaskDTO add: {
                    NewTaskDTO input = add.addTask();
                    long id = newIds.get(input.clientRef());
                    RouteTaskFacts parent = null;
                    if (input.parentTaskId() != null) {
                        long parentId = GoalChangeSupport.id(input.parentTaskId());
                        parent = current(goal, parentId, versions, false);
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
                    List<PreviewRefVO> goals = parent == null
                        ? List.of(GoalChangeSupport.ref(RefTargetType.GOAL, goal.id(), goal.name()))
                        : parent.affectedGoals();
                    previews.add(new RouteTaskEditVO(Kind.ADD_TASK,
                        GoalChangeSupport.ref(RefTargetType.TASK, id, input.name()),
                        parent == null ? null : parent.task(), goals, List.of(), null, input.executionScope(),
                        null, input.completionCriteria(), List.of()));
                    break;
                }
                case UpdateTaskScopeDTO update: {
                    TaskScopeDTO input = update.updateTaskScope();
                    RouteTaskFacts task =
                        edited(goal, input.taskId(), input.baseVersion(), changed, versions, reviewing, false);
                    if (!present(input.executionScope()) && !present(input.completionCriteria())) {
                        throw GoalChangeSupport.invalidReference("任务范围修订需要明确指定范围或完成标准");
                    }
                    UpdateTaskDetailsDTO patch = UpdateTaskDetailsDTO.builder().executionScope(input.executionScope())
                        .completionCriteria(input.completionCriteria()).build();
                    writes.add(tasks.prepareRouteScope(GoalChangeSupport.id(input.taskId()), patch, now));
                    previews.add(new RouteTaskEditVO(Kind.UPDATE_TASK_SCOPE, task.task(), task.parent(),
                        task.affectedGoals(), List.of(), task.executionScope(),
                        present(input.executionScope()) ? input.executionScope().get() : task.executionScope(),
                        task.completionCriteria(),
                        present(input.completionCriteria()) ? input.completionCriteria().get()
                            : task.completionCriteria(),
                        List.of()));
                    break;
                }
                case CancelTaskDTO cancel: {
                    long id = GoalChangeSupport.id(cancel.cancelTask().taskId());
                    RouteTaskFacts task = edited(goal, cancel.cancelTask().taskId(), cancel.cancelTask().baseVersion(),
                        changed, versions, reviewing, true);
                    writes.add(tasks.prepareRouteCancellation(id, now));
                    List<PreviewRefVO> descendants = blockedDescendants(task, cancellations, additionsByParent);
                    previews.add(new RouteTaskEditVO(Kind.CANCEL_TASK, task.task(), task.parent(),
                        task.affectedGoals(), task.dependentTasks(), null, null, null, null, descendants));
                    break;
                }
                default:
                    break;
            }
        }
        return new Prepared(List.copyOf(previews), operation -> {
            if (!additions.isEmpty()) {
                tasks.createNested(additions, operation, now);
            }
            writes.forEach(write -> write.accept(operation));
        });
    }

    private static Map<Long, List<PreviewRefVO>> additionsByParent(List<RouteEditDTO> edits, Map<String, Long> newIds) {
        return edits.stream().filter(AddTaskDTO.class::isInstance).map(AddTaskDTO.class::cast).map(AddTaskDTO::addTask)
            .filter(task -> task.parentTaskId() != null)
            .collect(Collectors.groupingBy(task -> GoalChangeSupport.id(task.parentTaskId()),
                Collectors.mapping(task -> GoalChangeSupport.ref(RefTargetType.TASK, newIds.get(task.clientRef()),
                    task.name()), Collectors.toList())));
    }

    private static List<PreviewRefVO> blockedDescendants(RouteTaskFacts task, Set<Long> cancellations,
        Map<Long, List<PreviewRefVO>> additions) {
        return task.blockedDescendants().stream()
            .filter(ref -> !cancellations.contains(GoalChangeSupport.id(ref.id())))
            .flatMap(ref -> Stream.concat(Stream.of(ref),
                additions.getOrDefault(GoalChangeSupport.id(ref.id()), List.of()).stream()))
            .toList();
    }

    private RouteTaskFacts edited(Goal goal, String value, long baseVersion, Set<Long> changed,
        SortedMap<String, Long> versions, boolean reviewing, boolean cancellation) {
        long id = GoalChangeSupport.id(value);
        if (!changed.add(id)) {
            throw GoalChangeSupport.invalidReference("同一组路线修改不可重复编辑或取消同一任务");
        }
        RouteTaskFacts detail = current(goal, id, versions, cancellation);
        if (!reviewing && detail.version() != baseVersion) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "任务已更新，请刷新后重试",
                problem -> problem.setVersionConflict(new VersionConflict(detail.version(),
                    VersionConflict.OperationEnum.MODIFY, List.of())));
        }
        return detail;
    }

    private RouteTaskFacts current(Goal goal, long id, SortedMap<String, Long> versions, boolean cancellation) {
        RouteTaskFacts task = queries.routeTask(id, cancellation);
        if (task.affectedGoals().stream().noneMatch(ref -> GoalChangeSupport.id(ref.id()) == goal.id())) {
            throw GoalChangeSupport.invalidReference("所选任务不归属本路线的目标");
        }
        versions.put("TASK:" + id, task.version());
        versions.put("TASK:" + task.rootId(), task.rootVersion());
        return task;
    }

    private static boolean present(JsonNullable<String> value) {
        return value != null && value.isPresent();
    }

    public record Prepared(List<RouteTaskEditVO> previews, LongConsumer apply) {
    }
}
