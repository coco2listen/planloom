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
import com.planloom.task.model.enums.TaskAction;
import com.planloom.task.model.vo.TaskDetailVO;
import com.planloom.task.model.vo.TaskDetailVO.SuccessorVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskAttributionVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.task.service.TaskQueryService;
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
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.beans.factory.ObjectProvider;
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
    /** TaskService 也提供待确认变更读回，延迟获取以复用写入规则。 */
    private final ObjectProvider<TaskService> taskServices;

    public Prepared prepare(Goal goal, List<RouteEditDTO> edits, Map<String, Long> newIds,
        SortedMap<String, Long> versions, Instant now, boolean reviewing) {
        List<RouteTaskEditVO> previews = new ArrayList<>();
        List<LongConsumer> writes = new ArrayList<>();
        List<NestedTask> additions = new ArrayList<>();
        Set<Long> changed = new HashSet<>();
        Set<Long> cancellations = edits.stream().filter(CancelTaskDTO.class::isInstance).map(CancelTaskDTO.class::cast)
            .map(edit -> GoalChangeSupport.id(edit.cancelTask().taskId())).collect(Collectors.toSet());
        for (RouteEditDTO edit : edits) {
            switch (edit) {
                case AddTaskDTO add: {
                    NewTaskDTO input = add.addTask();
                    long id = newIds.get(input.clientRef());
                    TaskDetailVO parent = null;
                    if (input.parentTaskId() != null) {
                        long parentId = GoalChangeSupport.id(input.parentTaskId());
                        parent = current(goal, parentId, versions);
                        if (cancellations.contains(parentId)
                            || !parent.task().allowedActions().contains(TaskAction.CANCEL)) {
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
                        : affectedGoals(parent);
                    previews.add(new RouteTaskEditVO(Kind.ADD_TASK,
                        GoalChangeSupport.ref(RefTargetType.TASK, id, input.name()),
                        parent == null ? null : ref(parent.task()), goals, List.of(), null, input.executionScope(),
                        null, input.completionCriteria()));
                    break;
                }
                case UpdateTaskScopeDTO update: {
                    TaskScopeDTO input = update.updateTaskScope();
                    TaskDetailVO detail =
                        edited(goal, input.taskId(), input.baseVersion(), changed, versions, reviewing);
                    TaskVO task = detail.task();
                    if (!present(input.executionScope()) && !present(input.completionCriteria())) {
                        throw GoalChangeSupport.invalidReference("任务范围修订需要明确指定范围或完成标准");
                    }
                    UpdateTaskDetailsDTO patch = UpdateTaskDetailsDTO.builder().executionScope(input.executionScope())
                        .completionCriteria(input.completionCriteria()).build();
                    writes.add(
                        taskServices.getObject().prepareRouteScope(GoalChangeSupport.id(input.taskId()), patch, now));
                    previews.add(new RouteTaskEditVO(Kind.UPDATE_TASK_SCOPE, ref(task), task.parent(),
                        affectedGoals(detail), List.of(), task.executionScope(),
                        present(input.executionScope()) ? input.executionScope().get() : task.executionScope(),
                        task.completionCriteria(),
                        present(input.completionCriteria()) ? input.completionCriteria().get()
                            : task.completionCriteria()));
                    break;
                }
                case CancelTaskDTO cancel: {
                    long id = GoalChangeSupport.id(cancel.cancelTask().taskId());
                    TaskDetailVO detail = edited(goal, cancel.cancelTask().taskId(), cancel.cancelTask().baseVersion(),
                        changed, versions, reviewing);
                    writes.add(taskServices.getObject().prepareRouteCancellation(id, now));
                    previews.add(new RouteTaskEditVO(Kind.CANCEL_TASK, ref(detail.task()), detail.task().parent(),
                        affectedGoals(detail), detail.successors().stream().map(SuccessorVO::task).toList(),
                        null, null, null, null));
                    break;
                }
                default:
                    break;
            }
        }
        return new Prepared(List.copyOf(previews), operation -> {
            if (!additions.isEmpty()) {
                taskServices.getObject().createNested(additions, operation, now);
            }
            writes.forEach(write -> write.accept(operation));
        });
    }

    private TaskDetailVO edited(Goal goal, String value, long baseVersion, Set<Long> changed,
        SortedMap<String, Long> versions, boolean reviewing) {
        long id = GoalChangeSupport.id(value);
        if (!changed.add(id)) {
            throw GoalChangeSupport.invalidReference("同一组路线修改不可重复编辑或取消同一任务");
        }
        TaskDetailVO detail = current(goal, id, versions);
        if (!reviewing && detail.task().version() != baseVersion) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "任务已更新，请刷新后重试",
                problem -> problem.setVersionConflict(new VersionConflict(detail.task().version(),
                    VersionConflict.OperationEnum.MODIFY, List.of())));
        }
        return detail;
    }

    private TaskDetailVO current(Goal goal, long id, SortedMap<String, Long> versions) {
        TaskDetailVO detail = queries.detail(id, true, List.of());
        if (detail.attributions().stream().noneMatch(path -> GoalChangeSupport.id(path.goal().id()) == goal.id())) {
            throw GoalChangeSupport.invalidReference("所选任务不归属本路线的目标");
        }
        versions.put("TASK:" + id, detail.task().version());
        PreviewRefVO root = detail.task().root();
        if (root != null && GoalChangeSupport.id(root.id()) != id) {
            TaskDetailVO rootDetail = queries.detail(GoalChangeSupport.id(root.id()), true, List.of());
            versions.put("TASK:" + root.id(), rootDetail.task().version());
        }
        return detail;
    }

    private static List<PreviewRefVO> affectedGoals(TaskDetailVO detail) {
        return detail.attributions().stream().map(TaskAttributionVO::goal).toList();
    }

    private static PreviewRefVO ref(TaskVO task) {
        return GoalChangeSupport.ref(RefTargetType.TASK, GoalChangeSupport.id(task.taskId()), task.name());
    }

    private static boolean present(JsonNullable<String> value) {
        return value != null && value.isPresent();
    }

    public record Prepared(List<RouteTaskEditVO> previews, LongConsumer apply) {
    }
}
