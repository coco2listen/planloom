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
import com.planloom.dayplan.model.dto.CreateDraftItemDTO;
import com.planloom.dayplan.model.dto.CreatePlanItemDTO;
import com.planloom.dayplan.model.dto.PlanItemChangeDTO;
import com.planloom.dayplan.model.dto.PublishDraftDTO;
import com.planloom.dayplan.model.dto.RejectDraftDTO;
import com.planloom.dayplan.model.dto.ReplaceDraftDTO;
import com.planloom.dayplan.model.dto.UpdateDraftItemDTO;
import com.planloom.dayplan.model.dto.UpdatePlanItemDTO;
import com.planloom.dayplan.model.enums.DraftStatus;
import com.planloom.dayplan.model.vo.DayPlanReplanReceiptVO;
import com.planloom.dayplan.model.vo.CreateDayPlanReceiptVO;
import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanVO;
import com.planloom.dayplan.model.vo.DraftHistoryPageVO;
import com.planloom.dayplan.model.vo.DraftRecordVO;
import com.planloom.dayplan.model.vo.DraftVO;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import static com.planloom.dayplan.service.DayPlanIds.id;

/**
 * 提供日计划、草稿审核和计划版本历史的 HTTP 接口。
 *
 * @author silas
 * @since 2026-11-20
 */
@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class DayPlanController {
    /** 草稿发布与拒绝结果核实的 OpenAPI 说明。 */
    private static final String DRAFT_RESULT_DESCRIPTION =
        "Web-only read of a committed request in the current planning space. Send the original key, target and body. "
            + "The request never applies or retries the operation; data is null when no matching key has committed. "
            + "A key bound to another request or channel is rejected.";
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
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key) {

        breakTimer.playChime(key);
        return Result.success(null);
    }

    /**
     * 读取同一业务日期的作息、正式计划、草稿摘要和执行情况。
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
     * 读取当前草稿以及与最近一次 AI 更新前基准修订相比的差异。
     *
     * @param date 目标业务日期
     * @return 封装当前草稿的成功响应，没有活跃草稿时 {@code data} 为 {@code null}
     */
    @McpTool("get_draft")
    @Operation(
        summary = "读取日计划草稿聚合数据",
        description = "Draft review aggregate for one business date, including per-field diff against the "
            + "revision before the latest AI replacement. Field-level schema is completed by the "
            + "dayplan contract ticket.")
    @GetMapping("/days/{businessDate}/draft")
    public Result<DraftVO> getDraft(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        return Result.success(service.draft(date, mcp()));
    }

    /**
     * 按草稿倒序分页读取各草稿及其全部修订快照。
     *
     * @param date 目标业务日期
     * @param status 草稿状态过滤条件，{@code null} 表示不限制状态
     * @param before 上一页返回的排他游标，{@code null} 表示从最新记录开始
     * @param limit 本页最多返回的记录数
     * @return 封装草稿历史、本次筛选的总数和下一页游标的成功响应
     * @throws BusinessException 游标无效时
     */
    @McpTool("list_draft_revisions")
    @Operation(
        summary = "读取草稿与修订历史",
        description = "Drafts of the date (active, rejected, published), newest first, each with all of its "
            + "revisions as full snapshots. Paged by draft, so \"the three latest rejected drafts\" is "
            + "status=REJECTED&limit=3 (ticket 48 Q17, Q21).")
    @GetMapping("/days/{businessDate}/draft-revisions")
    public Result<DraftHistoryPageVO> listDraftRevisions(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestParam(value = "status", required = false) @Nullable DraftStatus status,
        @Valid @RequestParam(value = "before", required = false) @Nullable String before,
        @Min(value = 1) @Max(value = 10) @Valid @RequestParam(value = "limit", required = false,
            defaultValue = "3") Integer limit) {

        return Result.success(service.draftHistory(date, status, before, limit));
    }

    /**
     * 按版本号倒序读取相邻版本差异和完整计划快照。
     *
     * @param date 目标业务日期
     * @param before 上一页返回的排他游标，{@code null} 表示从最新记录开始
     * @param limit 本页最多返回的记录数
     * @return 封装版本历史和下一页游标的成功响应
     * @throws BusinessException 调用渠道不允许、正式计划存在且游标无效时
     */
    @Operation(
        summary = "读取计划版本历史",
        description = "Web only. Plan-layer versions newest first with changes against the previous version and"
            + " full content.")
    @GetMapping("/days/{businessDate}/plan-versions")
    public Result<PlanVersionPageVO> listPlanVersions(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestParam(value = "before", required = false) @Nullable String before,
        @Min(value = 1) @Max(value = 200) @Valid @RequestParam(value = "limit", required = false,
            defaultValue = "50") Integer limit) {

        require(false);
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
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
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
     * 在下一业务日期创建草稿，或整份替换活跃草稿并写入新的 AI 修订。
     *
     * @param date 目标业务日期
     * @param key 客户端提交的幂等键
     * @param input 草稿标识与基准版本、AI 摘要及整份排程内容
     * @return 封装最新草稿的成功响应
     * @throws BusinessException 调用渠道不允许、草稿身份或版本不符、日期不开放或排程有冲突时
     */
    @McpTool(value = "replace_draft", mcpOnly = true)
    @Operation(
        summary = "创建或整份替换草稿（Plan Tomorrow）",
        description = "MCP only. Creates the draft for the next business date (draftId and baseDraftVersion "
            + "both null; no active draft may exist) or replaces the active draft (both must match). "
            + "Only the next business date is open (ticket 48 Q16). One transaction writes the draft if"
            + " new, a new MCP revision with the server-computed capacity snapshot, its items and "
            + "unscheduled tasks. The draft may not contain scheduling conflicts. 201 when created, 200"
            + " when replaced.")
    @PutMapping("/days/{businessDate}/draft")
    public Result<DraftVO> replaceDraft(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody ReplaceDraftDTO input) {

        require(true);
        return reply(service.replaceDraft(date, key, input));
    }

    /**
     * 增加草稿计划项并写入全量草稿修订，排程冲突随结果返回。
     *
     * @param draft 草稿标识
     * @param key 客户端提交的幂等键
     * @param input 草稿基准版本、新计划项类型、活动标签和时段
     * @return 封装最新草稿的成功响应
     * @throws BusinessException 调用渠道不允许、草稿已变化、已过期、基准版本不存在或计划项数据无效时
     */
    @Operation(
        summary = "新增草稿计划项",
        description = "Web adds an item and writes a whole-draft revision. An ordinary task with an"
            + " unfinished direct predecessor is rejected with SCHEDULING_CONFLICTS and specific"
            + " dependency details. Other scheduling conflicts retain their existing save policy.")
    @PostMapping("/drafts/{draftId}/items")
    public Result<DraftVO> createDraftItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreateDraftItemDTO input) {

        require(false);
        return reply(service.createDraftItem(id(draft), key, input));
    }

    /**
     * 更新草稿计划项，按基准修订检测提交字段的并发变化。
     *
     * @param draft 草稿标识
     * @param item 计划项标识
     * @param key 客户端提交的幂等键
     * @param input 草稿基准版本及要修改的计划项字段
     * @return 封装最新草稿的成功响应
     * @throws BusinessException 调用渠道不允许、草稿已变化、已过期、计划项无效或有字段冲突时
     */
    @Operation(
        summary = "修改草稿计划项",
        description = "Changed fields since baseDraftVersion are computed by planItemId and intersected"
            + " with submitted fields. An item removed since the base reports the field \"item\"."
            + " An ordinary task move or relink with an unfinished direct predecessor is rejected"
            + " with SCHEDULING_CONFLICTS. Draft not active or replaced: DRAFT_CHANGED.")
    @PatchMapping("/drafts/{draftId}/items/{planItemId}")
    public Result<DraftVO> updateDraftItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateDraftItemDTO input) {

        require(false);
        return reply(service.updateDraftItem(id(draft), id(item), key, input));
    }

    /**
     * 写入移除该项的草稿修订，基准中存在但已移除的项可直接返回当前草稿。
     *
     * @param draft 草稿标识
     * @param item 计划项标识
     * @param base 草稿基准版本
     * @param key 客户端提交的幂等键
     * @return 封装最新草稿的成功响应
     * @throws BusinessException 调用渠道不允许、草稿已变化、已过期、该项在基准中不存在或已被修改时
     */
    @Operation(
        summary = "删除草稿计划项",
        description = "Writes a revision without the item. If the item changed after baseDraftVersion, returns "
            + "VERSION_CONFLICT with operation DELETE and the changed fields. If it was already removed"
            + " and existed in the base revision, returns the current draft. An item that never existed"
            + " in the base revision of this draft is 404.")
    @DeleteMapping("/drafts/{draftId}/items/{planItemId}")
    public Result<DraftVO> deleteDraftItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @NotNull @Min(value = 0L) @Valid @RequestParam(value = "baseDraftVersion", required = true) Long base,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key) {

        require(false);
        return reply(service.deleteDraftItem(id(draft), id(item), base, key));
    }

    /**
     * 按草稿版本复核最新排程并发布，创建首个正式计划版本。
     *
     * @param draft 草稿标识
     * @param key 客户端提交的幂等键
     * @param input 审核时所见的草稿版本
     * @return 封装正式计划概要的成功响应
     * @throws BusinessException 调用渠道不允许、草稿已变化、已过期、作息未配置、已有正式计划或排程有冲突时
     */
    @Operation(
        summary = "发布草稿为正式计划",
        description = "Conditioned on draftId and the whole draft version. In one transaction re-validates "
            + "scheduling, schedule configuration, date and task schedulability with the latest state, "
            + "writes business_day.published_at, creates the day plan and version 1, and marks the "
            + "draft PUBLISHED.")
    @PostMapping("/drafts/{draftId}/publish")
    public Result<FormalPlanSummaryVO> publishDraft(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody PublishDraftDTO input) {

        require(false);
        return reply(service.publish(id(draft), key, input));
    }

    /**
     * 用原请求核实草稿发布是否已提交。
     *
     * @return 已提交的结果或空数据
     */
    @Operation(summary = "核实草稿发布结果", description = DRAFT_RESULT_DESCRIPTION)
    @PostMapping("/drafts/{draftId}/publish/result")
    public Result<FormalPlanSummaryVO> readPublishDraftResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody PublishDraftDTO input) {

        require(false);
        Replay<FormalPlanSummaryVO> saved = service.readPublishResult(id(draft), key, input);
        return Result.success(saved == null ? null : saved.body());
    }

    /**
     * 按草稿版本拒绝草稿并保留只读历史。
     *
     * @param draft 草稿标识
     * @param key 客户端提交的幂等键
     * @param input 审核时所见的草稿版本及拒绝理由，理由可明确提交 {@code null}
     * @return 封装被拒绝草稿记录的成功响应
     * @throws BusinessException 调用渠道不允许、草稿已变化、已过期或未明确提交拒绝理由的取值时
     */
    @Operation(
        summary = "拒绝草稿",
        description = "Conditioned on draftId and the whole draft version; the reason is optional. The rejected"
            + " draft stays read-only and is read through listDraftRevisions.")
    @PostMapping("/drafts/{draftId}/reject")
    public Result<DraftRecordVO> rejectDraft(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody RejectDraftDTO input) {

        require(false);
        return reply(service.reject(id(draft), key, input));
    }

    /**
     * 用原请求核实草稿拒绝是否已提交。
     *
     * @return 已提交的结果或空数据
     */
    @Operation(summary = "核实草稿拒绝结果", description = DRAFT_RESULT_DESCRIPTION)
    @PostMapping("/drafts/{draftId}/reject/result")
    public Result<DraftRecordVO> readRejectDraftResult(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody RejectDraftDTO input) {

        require(false);
        Replay<DraftRecordVO> saved = service.readRejectResult(id(draft), key, input);
        return Result.success(saved == null ? null : saved.body());
    }

    /** 调整下一业务日期正式计划中的指定计划项。 */
    @McpTool(value = "apply_plan_item_change", mcpOnly = true)
    @Operation(summary = "调整明天的正式计划项",
        description = "MCP only. Add, move or remove one item from the next business date's formal plan. Uses the"
            + " latest plan, preserves unrelated changes and saves one version for an actual change. Remove checks"
            + " the specified item's time range revision since basePlanVersion and rejects execution facts or a"
            + " review pass. Replay returns the original receipt.")
    @PostMapping("/days/{businessDate}/plan-item-changes")
    public Result<PlanItemChangeReceiptVO> applyPlanItemChange(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody PlanItemChangeDTO input) {

        require(true);
        return formalPlanReceipt(service.applyPlanItemChange(date, key, input));
    }

    /** 用原请求核实单项变更的结果。 */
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
     * @return 原始提交回执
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
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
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
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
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
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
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
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key) {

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
