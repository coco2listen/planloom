package com.planloom.dayplan.service;

import com.planloom.dayplan.model.dto.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.vo.CreateDayPlanVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.PlanItemChangeVO;
import java.time.Instant;
import java.time.LocalDate;

/**
 * 提供日计划读取和正式计划管理能力。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface DayPlanService {
    public CreateDayPlanVO createDayPlan(LocalDate date, CreateDayPlanDTO request);

    public DayPlanVO dayPlan(LocalDate date);

    public DayPlanVO readForReview(LocalDate date, Instant now);

    public DayPlanItemVO item(long id);

    public DayPlanItemVO item(long id, Instant now);

    public DayPlanItemVO createPlanItem(LocalDate date, CreatePlanItemDTO request);

    public PlanItemChangeVO applyPlanItemChange(LocalDate date, PlanItemChangeDTO request);

    public DayPlanItemVO updatePlanItem(long item, UpdatePlanItemDTO request);

    public FormalPlanSummaryVO deletePlanItem(long item);

}
