package com.planloom.dayplan.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.DayPlanRequestDTO.UpdatePlanItemDTO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.CreateDayPlanVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DayPlanVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.PlanItemChangeVO;
import com.planloom.dayplan.service.DayPlanService;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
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
import static com.planloom.common.web.RecordIds.recordId;

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class DayPlanController {
    private static final String CHIME_FILE = "/System/Library/Sounds/Glass.aiff";
    private static final long PLAY_TIMEOUT_SECONDS = 4L;
    private final DayPlanService service;

    @PostMapping("/break-timers/chime")
    public Result<Void> playBreakTimerChime() {

        Process process = null;
        try {
            process = new ProcessBuilder("/usr/bin/afplay", CHIME_FILE).redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .redirectError(ProcessBuilder.Redirect.DISCARD).start();
            if (process.waitFor(PLAY_TIMEOUT_SECONDS, TimeUnit.SECONDS) && process.exitValue() == 0) {
                return Result.success(null);
            }
        } catch (IOException ignored) {
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } finally {
            if (process != null && process.isAlive()) {
                process.destroyForcibly();
            }
        }
        throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "无法播放休息结束提示音");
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

        return Result.success(service.updatePlanItem(recordId(item), input));
    }

    @DeleteMapping("/plan-items/{planItemId}")
    public Result<FormalPlanSummaryVO> deletePlanItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item) {

        return Result.success(service.deletePlanItem(recordId(item)));
    }

}
