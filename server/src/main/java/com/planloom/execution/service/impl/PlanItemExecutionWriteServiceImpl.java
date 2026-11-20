package com.planloom.execution.service.impl;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.PlanItemExecutionWriteService;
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
    private final DayPlanService plans;

    @Override
    public DayPlanItemVO updateNote(long id, String key, UpdatePlanItemExecutionDTO request) {
        execution.updatePlanItemExecution(id, key, request);
        return plans.item(id);
    }

    @Override
    public DayPlanItemVO updateStatus(long id, String key, UpdateExecutionStatusDTO request) {
        execution.updatePlanItemStatus(id, key, request);
        return plans.item(id);
    }

    @Override
    public DayPlanItemVO setNoteVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        execution.setPlanItemNoteVoided(id, key, request, voided);
        return plans.item(id);
    }
}
