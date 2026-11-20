package com.planloom.dayplan.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.generated.model.*;
import java.time.LocalDate;

public interface DayPlanService {
    DayPlanVO dayPlan(LocalDate date, boolean mcp);
    DayPlanItemVO item(long id);
    DraftVO draft(LocalDate date, boolean mcp);
    DraftHistoryPageVO draftHistory(LocalDate date, DraftStatus status, String before, int limit);
    PlanVersionPageVO planHistory(LocalDate date, String before, int limit);
    Replay<DraftVO> replaceDraft(LocalDate date, String key, ReplaceDraftDTO request);
    Replay<DraftVO> createDraftItem(long draft, String key, CreateDraftItemDTO request);
    Replay<DraftVO> updateDraftItem(long draft, long item, String key, UpdateDraftItemDTO request);
    Replay<DraftVO> deleteDraftItem(long draft, long item, long base, String key);
    Replay<FormalPlanSummaryVO> publish(long draft, String key, PublishDraftDTO request);
    Replay<DraftRecordVO> reject(long draft, String key, RejectDraftDTO request);
    Replay<DayPlanItemVO> createPlanItem(LocalDate date, String key, CreatePlanItemDTO request);
    Replay<DayPlanItemVO> updatePlanItem(long item, String key, UpdatePlanItemDTO request);
    Replay<FormalPlanSummaryVO> deletePlanItem(long item, long base, String key);
}
