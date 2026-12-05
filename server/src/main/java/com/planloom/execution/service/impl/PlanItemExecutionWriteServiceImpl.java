package com.planloom.execution.service.impl;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.execution.model.dto.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.UpdateDispositionDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.vo.PlanItemTaskCompletionVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.PlanItemExecutionWriteService;
import com.planloom.task.model.vo.TaskCompletionResultVO;
import com.planloom.task.service.TaskCompletionService;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在同一事务中更新计划项执行层并读回完整计划项。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(rollbackFor = RuntimeException.class)
public class PlanItemExecutionWriteServiceImpl implements PlanItemExecutionWriteService {

    private final ExecutionService execution;
    private final TaskCompletionService taskCompletion;
    private final Clock clock;
    private final DayPlanService plans;

    @Override
    public DayPlanItemVO updateNote(long id, UpdatePlanItemExecutionDTO request) {
        Instant now = clock.instant();
        execution.updatePlanItemExecution(id, request, now);
        return plans.item(id, now);
    }

    @Override
    public DayPlanItemVO updateDisposition(long id, UpdateDispositionDTO request) {
        Instant now = clock.instant();
        execution.updatePlanItemDisposition(id, request, now);
        return plans.item(id, now);
    }

    @Override
    public DayPlanItemVO updateStatus(long id, UpdateExecutionStatusDTO request) {
        execution.updatePlanItemStatus(id, request);
        return plans.item(id);
    }

    @Override
    public PlanItemTaskCompletionVO completeWithTask(long id, CompletePlanItemWithTaskDTO request) {
        Instant now = clock.instant();
        long taskId = execution.completeLinkedTaskItem(id, request, now);
        VersionedActionDTO taskInput = new VersionedActionDTO(request.taskBaseVersion());
        TaskCompletionResultVO completed = taskCompletion.completeLinked(taskId, taskInput, now);
        return new PlanItemTaskCompletionVO(plans.item(id), completed);
    }

    @Override
    public DayPlanItemVO setNoteVoided(long id, VersionedActionDTO request, boolean voided) {
        execution.setPlanItemNoteVoided(id, request, voided);
        return plans.item(id);
    }
}
