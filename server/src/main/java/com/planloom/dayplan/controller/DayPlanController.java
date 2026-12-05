package com.planloom.dayplan.controller;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.dayplan.model.dto.DayPlanReplanDTO;
import com.planloom.dayplan.model.dto.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.vo.DayPlanReplanVO;
import com.planloom.dayplan.model.vo.CreateDayPlanVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.PlanItemChangeVO;
import com.planloom.dayplan.model.vo.PlanVersionPageVO;
import com.planloom.dayplan.service.BreakTimerService;
import com.planloom.dayplan.service.DayPlanService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.ResponseStatus;
import static com.planloom.dayplan.service.DayPlanIds.id;

/**
 * 提供日计划和计划版本历史的 HTTP 接口。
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

    /**
     * 播放休息结束提示音。
     *
     * @return 提示音播放完成的成功响应
     * @throws BusinessException 无法完成播放时
     */
    @PostMapping("/break-timers/chime")
    public Result<Void> playBreakTimerChime() {

        breakTimer.playChime();
        return Result.success(null);
    }

    /**
     * 读取同一业务日期的作息、正式计划和执行情况。
     *
     * @param date 目标业务日期
     * @return 封装日计划页聚合数据的成功响应
     */
    @GetMapping("/days/{businessDate}")
    public Result<DayPlanVO> getDayPlan(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        return Result.success(service.dayPlan(date));
    }

    /**
     * 按版本号倒序读取相邻版本差异和完整计划快照。
     *
     * @param date 目标业务日期
     * @param before 上一页返回的排他游标，{@code null} 表示从最新记录开始
     * @param limit 本页最多返回的记录数
     * @return 封装版本历史和下一页游标的成功响应
     * @throws BusinessException 正式计划存在且游标无效时
     */
    @GetMapping("/days/{businessDate}/plan-versions")
    public Result<PlanVersionPageVO> listPlanVersions(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestParam(value = "before", required = false) @Nullable String before,
        @Min(value = 1) @Max(value = 200) @Valid @RequestParam(value = "limit", required = false,
            defaultValue = "50") Integer limit) {

        return Result.success(service.planHistory(date, before, limit));
    }

    /**
     * 将用户确认的完整安排保存为下一业务日的正式计划首版。
     *
     * @param date 目标业务日期
     * @param input 用户确认的安排
     * @return 已保存的首版结果
     * @throws BusinessException 调用渠道不允许、日期不开放、正式计划已存在或排程不合法
     */
    @PostMapping("/days/{businessDate}/plan")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<CreateDayPlanVO> createDayPlan(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody CreateDayPlanDTO input) {

        return Result.success(service.createDayPlan(date, input));
    }

    /**
     * 调整下一业务日期正式计划中的指定计划项。
     *
     * @param date 目标业务日期
     * @param input 要执行的单项变更
     * @return 变更结果，无实际改动时没有新版本号
     * @throws BusinessException 日期、渠道、当前计划或变更违反约束时
     */
    @PostMapping("/days/{businessDate}/plan-item-changes")
    public Result<PlanItemChangeVO> applyPlanItemChange(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody PlanItemChangeDTO input) {

        return Result.success(service.applyPlanItemChange(date, input));
    }

    /**
     * 提交明天的整天重排。
     *
     * @param date 目标业务日期
     * @param input 已确认的变更列表
     * @return 变更结果，无实际改动时没有新版本号
     * @throws BusinessException 日期、渠道、当前计划或任一变更违反约束时
     */
    @PostMapping("/days/{businessDate}/plan-replans")
    public Result<DayPlanReplanVO> applyDayPlanReplan(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody DayPlanReplanDTO input) {

        return Result.success(service.applyDayPlanReplan(date, input));
    }

    /**
     * 新增正式计划项、初始化执行层并保存新的计划版本。
     *
     * @param date 目标业务日期
     * @param input 计划基准版本、新计划项类型、活动标签和时段
     * @return 封装新增计划项的成功响应
     * @throws BusinessException 调用渠道不允许、计划不存在、已冻结、基准版本不存在或计划项数据无效时
     */
    @PostMapping("/days/{businessDate}/plan-items")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<DayPlanItemVO> createPlanItem(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody CreatePlanItemDTO input) {

        return Result.success(service.createPlanItem(date, input));
    }

    /**
     * 根据最新正式计划修改计划项时段，实际修改时保存新版本。
     *
     * @param item 计划项标识
     * @param input 新时段及可选的旧客户端基准版本
     * @return 封装计划项的成功响应
     * @throws BusinessException 调用渠道不允许、计划项不存在、计划已冻结、时段已锁定或时段无效时
     */
    @PatchMapping("/plan-items/{planItemId}")
    public Result<DayPlanItemVO> updatePlanItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @Valid @RequestBody UpdatePlanItemDTO input) {

        return Result.success(service.updatePlanItem(id(item), input));
    }

    /**
     * 从正式计划移除计划项并保存新版本，保留已有历史与执行记录。
     *
     * @param item 计划项标识
     * @return 封装正式计划概要的成功响应
     * @throws BusinessException 调用渠道不允许、计划项不存在、计划已冻结、版本冲突或该项已有有效执行事实时
     */
    @DeleteMapping("/plan-items/{planItemId}")
    public Result<FormalPlanSummaryVO> deletePlanItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item) {

        return Result.success(service.deletePlanItem(id(item)));
    }

}
