package com.planloom.execution.service.impl;

import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.execution.model.dto.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.UpdateDispositionDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.vo.PlanItemTaskCompletionVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.ExecutionWriteOperation;
import com.planloom.execution.service.PlanItemExecutionWriteService;
import com.planloom.task.model.vo.TaskCompletionResultVO;
import com.planloom.task.service.TaskCompletionService;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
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
    private static final String COMPLETE = ExecutionWriteOperation.COMPLETE_PLAN_ITEM_WITH_TASK.operationId();

    private final ExecutionService execution;
    private final TaskCompletionService taskCompletion;
    private final AuditService audit;
    private final Clock clock;
    private final DayPlanService plans;

    @Override
    public DayPlanItemVO updateNote(long id, String key, UpdatePlanItemExecutionDTO request) {
        Instant now = clock.instant();
        execution.updatePlanItemExecution(id, key, request, now);
        return plans.item(id, false, now);
    }

    @Override
    public Receipt<DayPlanItemVO> updateDisposition(long id, String key, UpdateDispositionDTO request) {
        Instant now = clock.instant();
        long operationId = execution.updatePlanItemDisposition(id, key, request, now);
        return new Receipt<>(operationId, plans.itemForMcpReceipt(id, now));
    }

    @Override
    public DayPlanItemVO updateStatus(long id, String key, UpdateExecutionStatusDTO request) {
        execution.updatePlanItemStatus(id, key, request);
        return plans.item(id);
    }

    @Override
    public PlanItemTaskCompletionVO completeWithTask(long id, String key, CompletePlanItemWithTaskDTO request) {
        Instant now = clock.instant();
        Replay<PlanItemTaskCompletionVO> saved = audit.replay(key, COMPLETE, false, request, id,
            row -> new PlanItemTaskCompletionVO(plans.item(id), taskCompletion.replay(row.operationId(), now)));
        if (saved != null) {
            return saved.body();
        }
        long operation = audit.operation(COMPLETE, false, now);
        long taskId = execution.completeLinkedTaskItem(id, request, operation, now);
        PreviewedActionDTO taskInput = new PreviewedActionDTO(request.taskBaseVersion(), request.taskPreviewBasis());
        TaskCompletionResultVO completed = taskCompletion.completeLinked(taskId, taskInput, operation, now);
        audit.record(key, COMPLETE, false, request, id, HttpStatus.OK.value(), "PLAN_ITEM_EXECUTION", id, operation,
            now);
        return new PlanItemTaskCompletionVO(plans.item(id), completed);
    }

    @Override
    public DayPlanItemVO setNoteVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        execution.setPlanItemNoteVoided(id, key, request, voided);
        return plans.item(id);
    }
}
