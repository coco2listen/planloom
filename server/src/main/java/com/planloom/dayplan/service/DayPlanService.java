package com.planloom.dayplan.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.dayplan.model.dto.CreateDraftItemDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PublishDraftDTO;
import com.planloom.dayplan.model.dto.RejectDraftDTO;
import com.planloom.dayplan.model.dto.ReplaceDraftDTO;
import com.planloom.dayplan.model.dto.UpdateDraftItemDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.enums.DraftStatus;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.DraftHistoryPageVO;
import com.planloom.dayplan.model.vo.DraftRecordVO;
import com.planloom.dayplan.model.vo.DraftVO;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.PlanVersionPageVO;
import java.time.LocalDate;

public interface DayPlanService {
    public DayPlanVO dayPlan(LocalDate date, boolean mcp);
    public DayPlanItemVO item(long id);
    public DraftVO draft(LocalDate date, boolean mcp);
    public DraftHistoryPageVO draftHistory(LocalDate date, DraftStatus status, String before, int limit);
    public PlanVersionPageVO planHistory(LocalDate date, String before, int limit);
    public Replay<DraftVO> replaceDraft(LocalDate date, String key, ReplaceDraftDTO request);
    public Replay<DraftVO> createDraftItem(long draft, String key, CreateDraftItemDTO request);
    public Replay<DraftVO> updateDraftItem(long draft, long item, String key, UpdateDraftItemDTO request);
    public Replay<DraftVO> deleteDraftItem(long draft, long item, long base, String key);
    public Replay<FormalPlanSummaryVO> publish(long draft, String key, PublishDraftDTO request);
    public Replay<DraftRecordVO> reject(long draft, String key, RejectDraftDTO request);
    public Replay<DayPlanItemVO> createPlanItem(LocalDate date, String key, CreatePlanItemDTO request);
    public Replay<DayPlanItemVO> updatePlanItem(long item, String key, UpdatePlanItemDTO request);
    public Replay<FormalPlanSummaryVO> deletePlanItem(long item, long base, String key);
}
