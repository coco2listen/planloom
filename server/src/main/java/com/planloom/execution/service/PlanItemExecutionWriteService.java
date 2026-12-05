package com.planloom.execution.service;

import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.execution.model.dto.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.UpdateDispositionDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.vo.PlanItemTaskCompletionVO;

public interface PlanItemExecutionWriteService {

    public DayPlanItemVO updateNote(long id, UpdatePlanItemExecutionDTO request);

    public DayPlanItemVO updateDisposition(long id, UpdateDispositionDTO request);

    public DayPlanItemVO updateStatus(long id, UpdateExecutionStatusDTO request);

    public PlanItemTaskCompletionVO completeWithTask(long id, CompletePlanItemWithTaskDTO request);

    public DayPlanItemVO clearNote(long id);
}
