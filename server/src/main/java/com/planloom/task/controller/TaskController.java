package com.planloom.task.controller;

import com.planloom.common.result.Result;
import com.planloom.goal.model.dto.GoalRequestDTO.GoalListQueryDTO.Deadline;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.task.model.dto.TaskRequestDTO.CreateRootTaskDTO;
import com.planloom.task.model.dto.TaskRequestDTO.CreateTaskDTO;
import com.planloom.task.model.dto.TaskRequestDTO.TaskListQueryDTO;
import com.planloom.task.model.dto.TaskRequestDTO.UpdateTaskDTO;
import com.planloom.task.model.dto.TaskRequestDTO.UpdateTaskDetailsDTO;
import com.planloom.task.model.dto.TaskRequestDTO.UpdateTaskNoteDTO;
import com.planloom.task.model.enums.TaskEnums.TaskAction;
import com.planloom.task.model.enums.TaskEnums.StartedFilter;
import com.planloom.task.model.enums.TaskEnums.TaskSort;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import com.planloom.task.model.enums.TaskEnums.TaskStatusFilter;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO;
import com.planloom.task.model.dto.TaskRequestDTO.TaskExecutionFactSearchDTO;
import com.planloom.task.model.vo.TaskResponseVO.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskCompletionPreviewVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskCompletionResultVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskCompletionUndoPreviewVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDeletionPreviewVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskListVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskNoteVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskNotesVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskVO;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskService;
import com.planloom.task.service.TaskCompletionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.common.web.ListQueryParameters.scalar;
import static com.planloom.common.web.ListQueryParameters.date;
import static com.planloom.common.web.ListQueryParameters.enumValue;
import static com.planloom.common.web.ListQueryParameters.enumList;
import static com.planloom.common.web.ListQueryParameters.invalid;
import static com.planloom.common.web.RecordIds.parseId;
import static com.planloom.common.web.RecordIds.recordId;

@RestController
@RequestMapping("/api/tasks")
@RequiredArgsConstructor
public class TaskController {
    private static final int MAX_QUERY_LENGTH = 200;

    private static final String STATUS = "status";

    private final TaskService tasks;
    private final TaskQueryService queries;
    private final TaskCompletionService completion;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Result<TaskVO> createTask(
        @Valid @RequestBody CreateTaskDTO request) {

        return Result.success(tasks.create(request));
    }

    @PostMapping("/root")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<TaskVO> createRootTask(
        @Valid @RequestBody CreateRootTaskDTO request) {

        return Result.success(tasks.createRoot(request));
    }

    @GetMapping
    public Result<TaskListVO> listTasks(
        @RequestParam MultiValueMap<String, String> query) {

        String q = scalar(query, "q");
        if (q != null && q.length() > MAX_QUERY_LENGTH) {
            throw invalid("q");
        }
        Deadline deadline = enumValue(query, "deadline", Deadline.class, null);
        LocalDate from = date(query, "deadlineFrom");
        LocalDate to = date(query, "deadlineTo");
        boolean range = deadline == Deadline.RANGE;
        boolean validRange = from != null && to != null && !from.isAfter(to);
        boolean hasBounds = from != null || to != null;
        boolean validDeadline = range ? validRange : !hasBounds;
        if (!validDeadline) {
            throw invalid("deadline");
        }
        TaskListQueryDTO filters = new TaskListQueryDTO(q, ids(query, "goalIds"),
            Boolean.TRUE.equals(flag(query, "includeIndependent")), ids(query, "activityTagIds"),
            Set.copyOf(enumList(query, "priority", Priority.class)), deadline, from, to, statuses(query),
            enumValue(query, "started", StartedFilter.class, null), Boolean.TRUE.equals(flag(query, "includeArchived")),
            flag(query, "schedulable"), enumValue(query, "sort", TaskSort.class, TaskSort.DUE_DATE),
            Boolean.TRUE.equals(flag(query, "includeUnmetPredecessors")),
            Boolean.TRUE.equals(flag(query, "includeScope")));
        return Result.success(tasks.list(filters));
    }

    @GetMapping("/{taskId}")
    public Result<TaskDetailVO> getTaskDetail(@PathVariable String taskId) {

        return Result.success(queries.detail(taskId(taskId)));
    }

    @GetMapping("/{taskId}/execution-facts")
    public Result<TaskExecutionFactsPageVO> searchTaskExecutionFacts(
        @PathVariable String taskId,
        @Valid TaskExecutionFactSearchDTO query) {

        return Result.success(tasks.searchExecutionFacts(taskId(taskId), query));
    }

    @GetMapping("/{taskId}/execution-history")
    public Result<TaskExecutionHistoryPageVO> listTaskExecutionHistory(
        @PathVariable String taskId,
        @RequestParam(required = false) String before,
        @RequestParam(defaultValue = "14") @Min(1) @Max(30) int limit) {

        return Result.success(tasks.executionHistory(taskId(taskId), before, limit));
    }

    @PatchMapping("/{taskId}")
    public Result<TaskVO> updateTask(
        @PathVariable String taskId,
        @Valid @RequestBody UpdateTaskDTO request) {

        return Result.success(tasks.update(taskId(taskId), request));
    }

    @PatchMapping("/{taskId}/details")
    public Result<TaskVO> updateTaskDetails(
        @PathVariable String taskId,
        @Valid @RequestBody UpdateTaskDetailsDTO request) {

        return Result.success(tasks.updateDetails(taskId(taskId), request));
    }

    @PostMapping("/{taskId}/pause")
    public Result<TaskVO> pauseTask(@PathVariable String taskId) {

        return Result.success(tasks.transition(taskId(taskId), TaskAction.PAUSE));
    }

    @PostMapping("/{taskId}/resume")
    public Result<TaskVO> resumeTask(@PathVariable String taskId) {

        return Result
            .success(tasks.transition(taskId(taskId), TaskAction.RESUME));
    }

    @PostMapping("/{taskId}/cancel")
    public Result<TaskVO> cancelTask(@PathVariable String taskId) {

        return Result
            .success(tasks.transition(taskId(taskId), TaskAction.CANCEL));
    }

    @PostMapping("/{taskId}/restore")
    public Result<TaskVO> restoreTask(@PathVariable String taskId) {

        return Result
            .success(tasks.transition(taskId(taskId), TaskAction.RESTORE));
    }

    @PostMapping("/{taskId}/complete/preview")
    public Result<TaskCompletionPreviewVO> previewTaskCompletion(@PathVariable String taskId) {

        return Result.success(completion.preview(taskId(taskId)));
    }

    @PostMapping("/{taskId}/complete")
    public Result<TaskCompletionResultVO> completeTask(@PathVariable String taskId) {

        return Result.success(completion.complete(taskId(taskId)));
    }

    @PostMapping("/{taskId}/undo-completion/preview")
    public Result<TaskCompletionUndoPreviewVO> previewTaskCompletionUndo(@PathVariable String taskId) {

        return Result.success(completion.previewUndo(taskId(taskId)));
    }

    @PostMapping("/{taskId}/undo-completion")
    public Result<TaskVO> undoTaskCompletion(@PathVariable String taskId) {

        return Result.success(completion.undo(taskId(taskId)));
    }

    @PostMapping("/{taskId}/archive")
    public Result<TaskVO> archiveTask(@PathVariable String taskId) {

        return Result.success(completion.setArchived(taskId(taskId), true));
    }

    @PostMapping("/{taskId}/unarchive")
    public Result<TaskVO> unarchiveTask(@PathVariable String taskId) {

        return Result.success(completion.setArchived(taskId(taskId), false));
    }

    @PostMapping("/{id}/deletion-preview")
    public Result<TaskDeletionPreviewVO> previewTaskDeletion(
        @PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id) {
        return Result.success(tasks.previewDeletion(recordId(id)));
    }

    @DeleteMapping("/{id}")
    public Result<Void> deleteTask(@PathVariable("id") @Pattern(regexp = "[0-9]{1,19}") String id) {
        tasks.delete(recordId(id));
        return Result.success(null);
    }

    @GetMapping("/{taskId}/notes")
    public Result<TaskNotesVO> listNotes(
        @PathVariable("taskId") @Pattern(regexp = "[0-9]{1,19}") String taskId,
        @RequestParam(value = "stageName", required = false) @Size(min = 1, max = 200) String stageName) {
        return Result.success(tasks.listNotes(recordId(taskId), stageName));
    }

    @PutMapping("/{taskId}/notes")
    public Result<TaskNoteVO> updateNote(
        @PathVariable("taskId") @Pattern(regexp = "[0-9]{1,19}") String taskId,
        @Valid @RequestBody UpdateTaskNoteDTO change) {
        return Result.success(tasks.updateNote(recordId(taskId), change));
    }

    private static long taskId(String value) {
        return parseId(value, () -> invalid("taskId"));
    }

    private static Set<TaskStatus> statuses(MultiValueMap<String, String> query) {
        List<TaskStatusFilter> filters = enumList(query, STATUS, TaskStatusFilter.class);
        if (filters.isEmpty()) {
            return Set.of(TaskStatus.TODO, TaskStatus.PAUSED);
        }
        if (filters.contains(TaskStatusFilter.ALL)) {
            if (filters.size() > 1) {
                throw invalid(STATUS);
            }
            return EnumSet.allOf(TaskStatus.class);
        }
        return filters.stream().map(filter -> TaskStatus.valueOf(filter.name())).collect(Collectors.toSet());
    }

    private static Boolean flag(MultiValueMap<String, String> query, String name) {
        String value = scalar(query, name);
        if (value == null) {
            return null;
        }
        return switch (value) {
            case "true" -> true;
            case "false" -> false;
            default -> throw invalid(name);
        };
    }

    private static Set<Long> ids(MultiValueMap<String, String> query, String name) {
        List<String> values = query.get(name);
        if (values == null) {
            return Set.of();
        }
        Set<Long> ids = values.stream().map(value -> parseId(value, () -> invalid(name))).collect(Collectors.toSet());
        if (ids.isEmpty() || ids.size() != values.size()) {
            throw invalid(name);
        }
        return ids;
    }

}
