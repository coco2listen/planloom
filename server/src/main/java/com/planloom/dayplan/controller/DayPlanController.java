package com.planloom.dayplan.controller;

import com.planloom.common.result.Result;
import com.planloom.dayplan.model.dto.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.vo.CreateDayPlanVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.PlanItemChangeVO;
import com.planloom.dayplan.service.BreakTimerService;
import com.planloom.dayplan.service.DayPlanService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.ResponseStatus;
import static com.planloom.dayplan.service.DayPlanIds.id;

/**
 * 提供日计划的 HTTP 接口。
 *
 * @author silas
 * @since 2026-11-20
 */
@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class DayPlanController {
    private final DayPlanService service;
    private final BreakTimerService breakTimer;

    @PostMapping("/break-timers/chime")
    public Result<Void> playBreakTimerChime() {

        breakTimer.playChime();
        return Result.success(null);
    }

    @GetMapping("/days/{businessDate}")
    public Result<DayPlanVO> getDayPlan(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        return Result.success(service.dayPlan(date));
    }

    @PostMapping("/days/{businessDate}/plan")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<CreateDayPlanVO> createDayPlan(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody CreateDayPlanDTO input) {

        return Result.success(service.createDayPlan(date, input));
    }

    @PostMapping("/days/{businessDate}/plan-item-changes")
    public Result<PlanItemChangeVO> applyPlanItemChange(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody PlanItemChangeDTO input) {

        return Result.success(service.applyPlanItemChange(date, input));
    }

    @PostMapping("/days/{businessDate}/plan-items")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<DayPlanItemVO> createPlanItem(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody CreatePlanItemDTO input) {

        return Result.success(service.createPlanItem(date, input));
    }

    @PatchMapping("/plan-items/{planItemId}")
    public Result<DayPlanItemVO> updatePlanItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @Valid @RequestBody UpdatePlanItemDTO input) {

        return Result.success(service.updatePlanItem(id(item), input));
    }

    @DeleteMapping("/plan-items/{planItemId}")
    public Result<FormalPlanSummaryVO> deletePlanItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item) {

        return Result.success(service.deletePlanItem(id(item)));
    }

}
