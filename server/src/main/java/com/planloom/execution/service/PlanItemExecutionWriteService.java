package com.planloom.execution.service;

import com.planloom.dayplan.service.DayPlanService;
import com.planloom.generated.model.DayPlanItemVO;
import com.planloom.generated.model.UpdateExecutionStatusDTO;
import com.planloom.generated.model.UpdatePlanItemExecutionDTO;
import com.planloom.generated.model.VersionedActionDTO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class PlanItemExecutionWriteService {
    private final ExecutionService execution;
    private final DayPlanService plans;

    public DayPlanItemVO updateNote(long id, String key, UpdatePlanItemExecutionDTO request) {
        execution.updatePlanItemExecution(id, key, request);
        return plans.item(id);
    }

    public DayPlanItemVO updateStatus(long id, String key, UpdateExecutionStatusDTO request) {
        execution.updatePlanItemStatus(id, key, request);
        return plans.item(id);
    }

    public DayPlanItemVO setNoteVoided(long id, String key, VersionedActionDTO request, boolean voided) {
        execution.setPlanItemNoteVoided(id, key, request, voided);
        return plans.item(id);
    }
}
