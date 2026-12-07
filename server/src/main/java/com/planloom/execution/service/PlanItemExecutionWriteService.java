package com.planloom.execution.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DayPlanItemVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.execution.model.dto.ExecutionRequestDTO.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdateDispositionDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.ExecutionRequestDTO.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.vo.ExecutionResponseVO.PlanItemTaskCompletionVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskCompletionResultVO;
import com.planloom.task.service.TaskCompletionService;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(rollbackFor = RuntimeException.class)
public class PlanItemExecutionWriteService {

    private final ExecutionService execution;
    private final TaskCompletionService taskCompletion;
    private final Clock clock;
    private final DayPlanService plans;

    public DayPlanItemVO updateNote(long id, UpdatePlanItemExecutionDTO request) {
        Instant now = clock.instant();
        execution.updatePlanItemExecution(id, request, now);
        return plans.item(id, now);
    }

    public DayPlanItemVO updateDisposition(long id, UpdateDispositionDTO request) {
        Instant now = clock.instant();
        execution.updatePlanItemDisposition(id, request, now);
        return plans.item(id, now);
    }

    public DayPlanItemVO updateStatus(long id, UpdateExecutionStatusDTO request) {
        execution.updatePlanItemStatus(id, request);
        return plans.item(id);
    }

    public PlanItemTaskCompletionVO completeWithTask(long id, CompletePlanItemWithTaskDTO request) {
        Instant now = clock.instant();
        long taskId = execution.completeLinkedTaskItem(id, request, now);
        VersionedActionDTO taskInput = new VersionedActionDTO(request.taskBaseVersion());
        TaskCompletionResultVO completed = taskCompletion.completeLinked(taskId, taskInput, now);
        return new PlanItemTaskCompletionVO(plans.item(id), completed);
    }

    public DayPlanItemVO clearNote(long id) {
        execution.deletePlanItemNote(id, true);
        return plans.item(id);
    }
}
