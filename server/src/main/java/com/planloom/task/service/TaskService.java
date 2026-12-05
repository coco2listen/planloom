package com.planloom.task.service;

import com.planloom.task.model.dto.CreateRootTaskDTO;
import com.planloom.task.model.dto.CreateTaskDTO;
import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.dto.UpdateTaskDTO;
import com.planloom.task.model.dto.UpdateTaskDetailsDTO;
import com.planloom.task.model.enums.TaskAction;
import com.planloom.task.model.dto.TaskExecutionFactSearchDTO;
import com.planloom.task.model.vo.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import java.time.Instant;
import java.util.List;

public interface TaskService {
    public TaskVO create(CreateTaskDTO request);

    public TaskVO createRoot(CreateRootTaskDTO request);

    public void createNested(List<NestedTask> tasks, Instant now);

    public TaskListVO list(TaskListQueryDTO query);

    public TaskExecutionHistoryPageVO executionHistory(long taskId, String before, int limit);

    public TaskExecutionFactsPageVO searchExecutionFacts(long taskId, TaskExecutionFactSearchDTO query);

    public TaskVO update(long id, UpdateTaskDTO request);

    public TaskVO updateDetails(long id, UpdateTaskDetailsDTO request);

    public TaskVO transition(long id, TaskAction action);

    public Runnable prepareRouteScope(long taskId, UpdateTaskDetailsDTO request, Instant now);

    public Runnable prepareRouteCancellation(long taskId, Instant now);

    public record NestedTask(long taskId, CreateTaskDTO request) {
    }
}
