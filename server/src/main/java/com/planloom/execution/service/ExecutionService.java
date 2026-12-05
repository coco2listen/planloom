package com.planloom.execution.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.execution.model.dto.RecordActivityResultDTO;
import com.planloom.execution.model.dto.CompletePlanItemWithTaskDTO;
import com.planloom.execution.model.dto.CreatePlanItemSegmentDTO;
import com.planloom.execution.model.dto.CreateQuickFeedbackDTO;
import com.planloom.execution.model.dto.CreateScheduleActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivityDTO;
import com.planloom.execution.model.dto.CreateUnplannedActivitySegmentDTO;
import com.planloom.execution.model.dto.StartPlanItemTimerDTO;
import com.planloom.execution.model.dto.StartUnplannedActivityTimerDTO;
import com.planloom.execution.model.dto.StopTimerDTO;
import com.planloom.execution.model.dto.UpdateExecutionSegmentDTO;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.dto.UpdateDispositionDTO;
import com.planloom.execution.model.dto.UpdateExecutionStatusDTO;
import com.planloom.execution.model.dto.UpdatePlanItemExecutionDTO;
import com.planloom.execution.model.dto.UpdateQuickFeedbackDTO;
import com.planloom.execution.model.dto.UpdateUnplannedActivityDTO;
import com.planloom.execution.model.enums.ExecutionFact;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.execution.model.enums.QuickFeedbackKind;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public interface ExecutionService {
    public void preserveDeletedTaskName(long id, String name);

    public PlanItemExecutionVO planItemExecution(long planItemId, String title, LocalDate ownerDate);

    public Map<Long, PlanItemExecutionVO> planItemExecutions(Map<Long, String> titles, LocalDate ownerDate);

    public List<ExecutionFact> facts(long planItemId);

    public void deleteVoidedPlanSegments(long planItemId);

    public List<UnplannedActivityVO> unplannedActivities(LocalDate date, LocalDate currentDate);

    public ReviewCarrierFacts reviewCarrier(long activityId);

    record ReviewCarrierFacts(LocalDate date, Long taskId, Long sequenceId, Integer round, boolean voided) {
    }

    public List<UnplannedActivityVO> unplannedActivitiesForReview(LocalDate date);

    public Optional<ExecutionSegmentVO> runningTimer();

    public Optional<String> runningTimerRevision();

    public UnplannedActivityVO ensureScheduleActivity(LocalDate date, CreateScheduleActivityDTO request);

    public UnplannedActivityVO createUnplannedActivity(LocalDate date, CreateUnplannedActivityDTO request);

    public UnplannedActivityVO updateUnplannedActivity(long id, UpdateUnplannedActivityDTO request);

    public UnplannedActivityVO recordActivityResult(long id, RecordActivityResultDTO request);

    public void completeReviewCarrier(boolean planItem, long id, String segmentId,
        Instant now);

    public UnplannedActivityVO updateUnplannedActivityDisposition(long id,
        UpdateDispositionDTO request);

    public UnplannedActivityVO setActivityVoided(long id, VersionedActionDTO request, boolean voided);

    public UnplannedActivityVO clearActivityNote(long id);

    public void updatePlanItemExecution(long id, UpdatePlanItemExecutionDTO request, Instant now);

    public void updatePlanItemDisposition(long id, UpdateDispositionDTO request, Instant now);

    public void updatePlanItemStatus(long id, UpdateExecutionStatusDTO request);

    public long completeLinkedTaskItem(long id, CompletePlanItemWithTaskDTO request, Instant now);

    public void clearPlanItemNote(long id);

    public QuickFeedbackVO createQuickFeedback(long id, CreateQuickFeedbackDTO request);

    public QuickFeedbackVO updateQuickFeedback(long id, QuickFeedbackKind kind, UpdateQuickFeedbackDTO request);

    public QuickFeedbackVO clearQuickFeedback(long id, QuickFeedbackKind kind);

    public QuickFeedbackVO createActivityQuickFeedback(long id, CreateQuickFeedbackDTO request);

    public QuickFeedbackVO updateActivityQuickFeedback(long id, QuickFeedbackKind kind, UpdateQuickFeedbackDTO request);

    public void clearActivityQuickFeedback(long id, QuickFeedbackKind kind);

    public ExecutionSegmentVO startPlanItemTimer(long id, StartPlanItemTimerDTO request);

    public ExecutionSegmentVO startActivityTimer(long id, StartUnplannedActivityTimerDTO request);

    public ExecutionSegmentVO stopTimer(long id, StopTimerDTO request);

    public ExecutionSegmentVO createPlanItemSegment(long id, CreatePlanItemSegmentDTO request);

    public ExecutionSegmentVO createActivitySegment(long id, CreateUnplannedActivitySegmentDTO request);

    public ExecutionSegmentVO updateSegment(long id, UpdateExecutionSegmentDTO request);

    public ExecutionSegmentVO setSegmentVoided(long id, VersionedActionDTO request, boolean voided);

    public void deleteSegment(long id, long baseVersion);

    public void deletePlanItemNote(long id, long baseVersion);

    public void deleteActivityNote(long id, long baseVersion);

    public void deleteSegmentFacts(ExecutionSegment segment);
}
