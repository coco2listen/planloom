package com.planloom.execution.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;

public interface PlanItemExecutionWriteService {


    public DayPlanItemVO updateNote(long id, String key, UpdatePlanItemExecutionDTO request);

    public DayPlanItemVO updateStatus(long id, String key, UpdateExecutionStatusDTO request);

    public DayPlanItemVO setNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);
}
