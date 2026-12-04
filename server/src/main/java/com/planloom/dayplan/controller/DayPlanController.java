package com.planloom.dayplan.controller;

import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.dayplan.model.dto.DayPlanReplanDTO;
import com.planloom.dayplan.model.dto.CreateDayPlanDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.vo.DayPlanReplanReceiptVO;
import com.planloom.dayplan.model.vo.CreateDayPlanReceiptVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.dayplan.model.vo.PlanItemChangeReceiptVO;
import com.planloom.dayplan.model.vo.PlanItemWriteResultVO;
import com.planloom.dayplan.model.vo.PlanVersionPageVO;
import com.planloom.dayplan.service.BreakTimerService;
import com.planloom.dayplan.service.DayPlanService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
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
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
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
    /** 正式计划项结果核实的 OpenAPI 说明。 */
    private static final String PLAN_ITEM_RESULT_DESCRIPTION =
        "Web-only lookup by original operation, scope, input and idempotency key. "
            + "Reads the committed item identity even if the item was subsequently removed. "
            + "Does not apply or repeat the write.";

    private final HttpServletResponse response;
    private final DayPlanService service;
    private final BreakTimerService breakTimer;
    private final HttpServletRequest request;

    /**
     * 播放休息结束提示音。
     *
     * @param key 当前休息的幂等键
     * @return 提示音播放完成的成功响应
     * @throws BusinessException 无法完成播放时
     */
    @Operation(summary = "播放休息结束提示音",
        description = "Web only. At the end of a break, the open browser requests one immediate sound from the "
            + "local service. The service does not schedule playback or write planning data. Within the same process, "
            + "replays of the last 128 completed requests return the original outcome without playing the sound again. "
            + "Available when the planning space is unavailable.")
    @PostMapping("/break-timers/chime")
    public Result<Void> playBreakTimerChime(
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key) {

        breakTimer.playChime(key);
        return Result.success(null);
    }

    /**
     * 读取同一业务日期的作息、正式计划和执行情况。
     *
     * @param date 目标业务日期
     * @return 封装日计划页聚合数据的成功响应
     */
    @McpTool("get_day_plan")
    @Operation(
        summary = "读取日计划页聚合数据",
        description = "Day plan page aggregate for one business date, read in one read-only transaction with a "
            + "single \"now\". Reading a future date never persists that business day. Field-level schema"
            + " is completed by the dayplan contract ticket.")
    @GetMapping("/days/{businessDate}")
    public Result<DayPlanVO> getDayPlan(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        return Result.success(service.dayPlan(date, mcp()));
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
    @McpTool("list_plan_versions")
    @Operation(
        summary = "读取计划版本历史",
        description = "Read committed plan-layer versions for the business date, newest first, with the operation "
            + "source, differences against the previous version and full saved content. A matching version is a "
            + "business fact and does not identify a request whose response was lost. An empty page does not "
            + "establish that a particular write did not execute.")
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
     * @param key 幂等键
     * @param input 用户确认的安排
     * @return 已保存的首版回执
     * @throws BusinessException 调用渠道不允许、日期不开放、正式计划已存在或排程不合法
     */
    @Operation(
        summary = "确认并创建正式计划首版",
        description = "MCP only. Creates version 1 and initializes execution after revalidating the next business "
            + "date and the entire confirmed schedule in one write transaction. Replay returns the original receipt.")
    @McpTool(value = "create_day_plan", mcpOnly = true)
    @PostMapping("/days/{businessDate}/plan")
    public Result<CreateDayPlanReceiptVO> createDayPlan(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody CreateDayPlanDTO input) {

        require(true);
        Replay<CreateDayPlanReceiptVO> saved = service.createDayPlan(date, key, input);
        response.setHeader(AuditService.OPERATION_ID_HEADER, Long.toString(saved.body().operationId()));
        return reply(saved);
    }

    /**
     * 用原请求核实正式首版是否已保存。
     *
     * @param date 原业务日期
     * @param key 原幂等键
     * @param input 原请求体
     * @return 已提交的回执或空数据
     * @throws BusinessException 调用渠道不允许或幂等键已用于其他请求
     */
    @Operation(
        summary = "核实正式计划首版创建结果",
        description = "MCP only. Looks up the original request by date, key and body without writing. "
            + "Returns null data when no matching write has committed.")
    @McpTool(value = "get_create_day_plan_result", mcpOnly = true)
    @PostMapping("/days/{businessDate}/plan/result")
    public Result<CreateDayPlanReceiptVO> getCreateDayPlanResult(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CreateDayPlanDTO input) {

        require(true);
        Replay<CreateDayPlanReceiptVO> saved = service.readCreateDayPlanResult(date, key, input);
        if (saved == null) {
            return Result.success(null);
        }
        response.setHeader(AuditService.OPERATION_ID_HEADER, Long.toString(saved.body().operationId()));
        return Result.success(saved.body());
    }

    /**
     * 调整下一业务日期正式计划中的指定计划项。
     *
     * @param date 目标业务日期
     * @param key 幂等键
     * @param input 要执行的单项变更
     * @return 原始提交回执，无实际改动时回执无新版本号
     * @throws BusinessException 日期、渠道、当前计划或变更违反约束，或者幂等键与原请求不匹配时
     */
    @McpTool(value = "apply_plan_item_change", mcpOnly = true)
    @Operation(summary = "调整明天的正式计划项",
        description = "MCP only. Add, move or remove one item from the next business date's formal plan. Uses the"
            + " latest plan, preserves unrelated changes and saves one version for an actual change. Remove checks"
            + " the specified item's time range revision since basePlanVersion and rejects execution facts or a"
            + " review pass. Replay returns the original receipt.")
    @PostMapping("/days/{businessDate}/plan-item-changes")
    public Result<PlanItemChangeReceiptVO> applyPlanItemChange(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody PlanItemChangeDTO input) {

        require(true);
        return formalPlanReceipt(service.applyPlanItemChange(date, key, input));
    }

    /**
     * 用原请求核实单项变更的结果。
     *
     * @param date 原目标业务日期
     * @param key 原幂等键
     * @param input 原单项变更
     * @return 原始回执或空数据
     * @throws BusinessException 渠道不允许或幂等键与原请求不匹配时
     */
    @McpTool(value = "read_plan_item_change_result", mcpOnly = true)
    @Operation(summary = "核实正式计划单项变更结果",
        description = "MCP only. Read the original receipt using the same date, change and key. Returns null when"
            + " no matching request has committed; never applies the change.")
    @PostMapping("/days/{businessDate}/plan-item-changes/result")
    public Result<PlanItemChangeReceiptVO> readPlanItemChangeResult(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody PlanItemChangeDTO input) {

        require(true);
        return formalPlanReceipt(service.readPlanItemChangeResult(date, key, input));
    }

    /**
     * 提交明天的整天重排。
     *
     * @param date 目标业务日期
     * @param key 幂等键
     * @param input 已确认的变更列表
     * @return 原始提交回执，无实际改动时回执无新版本号
     * @throws BusinessException 日期、渠道、当前计划或任一变更违反约束，或者幂等键与原请求不匹配时
     */
    @McpTool(value = "apply_day_plan_replan", mcpOnly = true)
    @Operation(summary = "提交已确认的明天整天重排",
        description = "MCP only. Apply the user-confirmed additions, moves and removals to the next business date's"
            + " latest formal plan in one transaction. Preserve unlisted items and validate scheduling against the"
            + " final plan. A plan item can be targeted only once. An invalid change rejects the entire batch."
            + " Replay returns the original receipt.")
    @PostMapping("/days/{businessDate}/plan-replans")
    public Result<DayPlanReplanReceiptVO> applyDayPlanReplan(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody DayPlanReplanDTO input) {

        require(true);
        return formalPlanReceipt(service.applyDayPlanReplan(date, key, input));
    }

    /**
     * 用原请求核实整天重排是否已提交。
     *
     * @param date 原目标业务日期
     * @param key 原幂等键
     * @param input 原变更列表
     * @return 原始回执或空数据
     * @throws BusinessException 渠道不允许或幂等键与原请求不匹配时
     */
    @McpTool(value = "read_day_plan_replan_result", mcpOnly = true)
    @Operation(summary = "核实明天整天重排结果",
        description = "MCP only. Read the original receipt using the same date, changes and key. Returns null when"
            + " no matching request has committed; never applies the change.")
    @PostMapping("/days/{businessDate}/plan-replans/result")
    public Result<DayPlanReplanReceiptVO> readDayPlanReplanResult(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody DayPlanReplanDTO input) {

        require(true);
        return formalPlanReceipt(service.readDayPlanReplanResult(date, key, input));
    }

    private <T> Result<T> formalPlanReceipt(Receipt<T> receipt) {
        if (receipt == null) {
            return Result.success(null);
        }
        response.setHeader(AuditService.OPERATION_ID_HEADER, Long.toString(receipt.operationId()));
        return Result.success(receipt.body());
    }

    /**
     * 新增正式计划项、初始化执行层并保存新的计划版本。
     *
     * @param date 目标业务日期
     * @param key 客户端提交的幂等键
     * @param input 计划基准版本、新计划项类型、活动标签和时段
     * @return 封装新增计划项的成功响应
     * @throws BusinessException 调用渠道不允许、计划不存在、已冻结、基准版本不存在或计划项数据无效时
     */
    @Operation(
        summary = "新增正式计划项",
        description = "Creates a plan version with the item and its execution layer. An ordinary task with"
            + " an unfinished direct predecessor is rejected with SCHEDULING_CONFLICTS. Other"
            + " scheduling conflicts retain their existing save policy.")
    @PostMapping("/days/{businessDate}/plan-items")
    public Result<DayPlanItemVO> createPlanItem(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody CreatePlanItemDTO input) {

        require(false);
        return reply(service.createPlanItem(date, key, input));
    }

    /**
     * 根据最新正式计划修改计划项时段，实际修改时保存新版本。
     *
     * @param item 计划项标识
     * @param key 客户端提交的幂等键
     * @param input 新时段及可选的旧客户端基准版本
     * @return 封装计划项的成功响应
     * @throws BusinessException 调用渠道不允许、计划项不存在、计划已冻结、时段已锁定或时段无效时
     */
    @Operation(
        summary = "修改正式计划项时段",
        description = "Plan-layer local adjustment by planItemId against the latest plan. The last successful time range wins. A move of an"
            + " ordinary task with an unfinished direct predecessor is rejected with"
            + " SCHEDULING_CONFLICTS. A move with a deleted linked task is rejected with REFERENCE_INVALID,"
            + " including a review item. Once an execution segment is recorded, the planned range is locked.")
    @PatchMapping("/plan-items/{planItemId}")
    public Result<DayPlanItemVO> updatePlanItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdatePlanItemDTO input) {

        require(false);
        return reply(service.updatePlanItem(id(item), key, input));
    }

    /**
     * 从正式计划移除计划项并保存新版本，保留已有历史与执行记录。
     *
     * @param item 计划项标识
     * @param base 计划层基准版本
     * @param key 客户端提交的幂等键
     * @return 封装正式计划概要的成功响应
     * @throws BusinessException 调用渠道不允许、计划项不存在、计划已冻结、版本冲突或该项已有有效执行事实时
     */
    @Operation(
        summary = "从正式计划删除计划项",
        description = "Creates a new plan version without the item; execution records are untouched. Rejected "
            + "while valid execution facts exist (04 Q18). Not a permanent deletion.")
    @DeleteMapping("/plan-items/{planItemId}")
    public Result<FormalPlanSummaryVO> deletePlanItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @NotNull @Min(value = 0L) @Valid @RequestParam(value = "basePlanVersion", required = true) Long base,
        @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key) {

        require(false);
        return reply(service.deletePlanItem(id(item), base, key));
    }

    /** 用原请求核实新增正式计划项是否已提交。 */
    @Operation(summary = "核实新增正式计划项结果", description = PLAN_ITEM_RESULT_DESCRIPTION)
    @PostMapping("/days/{businessDate}/plan-items/result")
    public Result<PlanItemWriteResultVO> readCreatePlanItemResult(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody CreatePlanItemDTO input) {

        require(false);
        return Result.success(service.readCreatePlanItemResult(date, key, input));
    }

    /** 用原请求核实时段调整是否已提交。 */
    @Operation(summary = "核实修改正式计划项结果", description = PLAN_ITEM_RESULT_DESCRIPTION)
    @PostMapping("/plan-items/{planItemId}/update/result")
    public Result<PlanItemWriteResultVO> readUpdatePlanItemResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdatePlanItemDTO input) {

        require(false);
        return Result.success(service.readUpdatePlanItemResult(id(item), key, input));
    }

    /** 用原请求核实移除正式计划项是否已提交。 */
    @Operation(summary = "核实移除正式计划项结果", description = PLAN_ITEM_RESULT_DESCRIPTION)
    @PostMapping("/plan-items/{planItemId}/delete/result")
    public Result<PlanItemWriteResultVO> readDeletePlanItemResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @NotNull @Min(value = 0L) @RequestParam("basePlanVersion") Long base,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key) {

        require(false);
        return Result.success(service.readDeletePlanItemResult(id(item), base, key));
    }

    private boolean mcp() {
        return SecurityConfig.isMcp(request);
    }

    private void require(boolean mcp) {
        if (mcp() != mcp) {
            throw new BusinessException(HttpStatus.FORBIDDEN, ProblemCode.CHANNEL_FORBIDDEN, "当前渠道不可执行此操作");
        }
    }

    private <T> Result<T> reply(Replay<T> result) {
        response.setStatus(result.status());
        return Result.success(result.body());
    }
}
