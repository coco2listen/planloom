package com.planloom.execution.service;

import com.planloom.generated.model.DayPlanItemVO;
import com.planloom.generated.model.UpdateExecutionStatusDTO;
import com.planloom.generated.model.UpdatePlanItemExecutionDTO;
import com.planloom.generated.model.VersionedActionDTO;

public interface PlanItemExecutionWriteService {


    public DayPlanItemVO updateNote(long id, String key, UpdatePlanItemExecutionDTO request);

    public DayPlanItemVO updateStatus(long id, String key, UpdateExecutionStatusDTO request);

    public DayPlanItemVO setNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);
}
