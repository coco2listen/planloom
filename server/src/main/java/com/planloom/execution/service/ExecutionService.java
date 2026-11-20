package com.planloom.execution.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.execution.model.dto.CreatePlanItemSegmentDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivitySegmentDTO;
import com.planloom.execution.model.dto.StartPlanItemTimerDTO;
import com.planloom.execution.model.dto.StartUnplannedActivityTimerDTO;
import com.planloom.execution.model.dto.StopTimerDTO;
import com.planloom.execution.model.dto.UpdateExecutionSegmentDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.UpdateUnplannedActivityDTO;
import com.planloom.execution.model.enums.ExecutionFact;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public interface ExecutionService {
    public void initialize(long planItemId, Instant now);
    public PlanItemExecutionVO planItemExecution(long planItemId, String title);
    public Map<Long, PlanItemExecutionVO> planItemExecutions(Map<Long, String> titles);
    public List<ExecutionFact> facts(long planItemId);
    public List<UnplannedActivityVO> unplannedActivities(LocalDate date, LocalDate currentDate, boolean mcp);
    public Optional<ExecutionSegmentVO> runningTimer();

    public UnplannedActivityVO createUnplannedActivity(LocalDate date, String key, CreateUnplannedActivityDTO request);
    public UnplannedActivityVO updateUnplannedActivity(long id, String key, UpdateUnplannedActivityDTO request);
    public UnplannedActivityVO setActivityVoided(long id, String key, VersionedActionDTO request, boolean voided);
    public UnplannedActivityVO setActivityNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);
    public void updatePlanItemExecution(long id, String key, UpdatePlanItemExecutionDTO request);
    public void updatePlanItemStatus(long id, String key, UpdateExecutionStatusDTO request);
    public void setPlanItemNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);
    public ExecutionSegmentVO startPlanItemTimer(long id, String key, StartPlanItemTimerDTO request);
    public ExecutionSegmentVO startActivityTimer(long id, String key, StartUnplannedActivityTimerDTO request);
    public ExecutionSegmentVO stopTimer(long id, String key, StopTimerDTO request);
    public ExecutionSegmentVO createPlanItemSegment(long id, String key, CreatePlanItemSegmentDTO request);
    public ExecutionSegmentVO createActivitySegment(long id, String key, CreateUnplannedActivitySegmentDTO request);
    public ExecutionSegmentVO updateSegment(long id, String key, UpdateExecutionSegmentDTO request);
    public ExecutionSegmentVO setSegmentVoided(long id, String key, VersionedActionDTO request, boolean voided);
}
