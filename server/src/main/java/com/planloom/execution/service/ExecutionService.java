package com.planloom.execution.service;

import com.planloom.generated.model.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public interface ExecutionService {
    void initialize(long planItemId, Instant now);
    PlanItemExecutionVO planItemExecution(long planItemId, String title);
    Map<Long, PlanItemExecutionVO> planItemExecutions(Map<Long, String> titles);
    List<ExecutionFact> facts(long planItemId);
    List<UnplannedActivityVO> unplannedActivities(LocalDate date, LocalDate currentDate, boolean mcp);
    Optional<ExecutionSegmentVO> runningTimer();

    UnplannedActivityVO createUnplannedActivity(LocalDate date, String key, CreateUnplannedActivityDTO request);
    UnplannedActivityVO updateUnplannedActivity(long id, String key, UpdateUnplannedActivityDTO request);
    UnplannedActivityVO setActivityVoided(long id, String key, VersionedActionDTO request, boolean voided);
    UnplannedActivityVO setActivityNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);
    void updatePlanItemExecution(long id, String key, UpdatePlanItemExecutionDTO request);
    void updatePlanItemStatus(long id, String key, UpdateExecutionStatusDTO request);
    void setPlanItemNoteVoided(long id, String key, VersionedActionDTO request, boolean voided);
    ExecutionSegmentVO startPlanItemTimer(long id, String key, StartPlanItemTimerDTO request);
    ExecutionSegmentVO startActivityTimer(long id, String key, StartUnplannedActivityTimerDTO request);
    ExecutionSegmentVO stopTimer(long id, String key, StopTimerDTO request);
    ExecutionSegmentVO createPlanItemSegment(long id, String key, CreatePlanItemSegmentDTO request);
    ExecutionSegmentVO createActivitySegment(long id, String key, CreateUnplannedActivitySegmentDTO request);
    ExecutionSegmentVO updateSegment(long id, String key, UpdateExecutionSegmentDTO request);
    ExecutionSegmentVO setSegmentVoided(long id, String key, VersionedActionDTO request, boolean voided);
}
