package com.planloom.dayplan.controller;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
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

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class DayPlanController {
    private final HttpServletResponse response;
    private final DayPlanService service;
    private final HttpServletRequest request;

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

    @Operation(
        summary = "新增草稿计划项",
        description = "Web adds an item; a new whole-draft Web revision is written. Saved even with scheduling "
            + "conflicts (including NOT_SCHEDULABLE), which are reported in the returned draft (03 Q8, "
            + "05 Q15.6).")
    @PostMapping("/drafts/{draftId}/items")
    public Result<DraftVO> createDraftItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreateDraftItemDTO input) {

        require(false);
        return reply(service.createDraftItem(id(draft), key, input));
    }

    @Operation(
        summary = "修改草稿计划项",
        description = "Changed fields since baseDraftVersion are computed by comparing revisions by planItemId "
            + "and intersected with the submitted fields (timeRange is one field). An item removed "
            + "since the base reports the field \"item\". Draft not active or replaced: DRAFT_CHANGED.")
    @PatchMapping("/drafts/{draftId}/items/{planItemId}")
    public Result<DraftVO> updateDraftItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateDraftItemDTO input) {

        require(false);
        return reply(service.updateDraftItem(id(draft), id(item), key, input));
    }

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

    @Operation(
        summary = "新增正式计划项",
        description = "Creates a new plan version (whole snapshot) with the item and its execution layer. Saved"
            + " even with scheduling conflicts.")
    @PostMapping("/days/{businessDate}/plan-items")
    public Result<DayPlanItemVO> createPlanItem(
        @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreatePlanItemDTO input) {

        require(false);
        return reply(service.createPlanItem(date, key, input));
    }

    @Operation(
        summary = "修改正式计划项时段",
        description = "Plan-layer local adjustment; creates a new plan version. Conflicts are computed by "
            + "comparing versions by planItemId.")
    @PatchMapping("/plan-items/{planItemId}")
    public Result<DayPlanItemVO> updatePlanItem(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdatePlanItemDTO input) {

        require(false);
        return reply(service.updatePlanItem(id(item), key, input));
    }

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

    private boolean mcp() {
        return SecurityConfig.isMcp(request);
    }

    private void require(boolean mcp) {
        if (mcp() != mcp) {
            throw new BusinessException(HttpStatus.FORBIDDEN, ProblemCode.CHANNEL_FORBIDDEN, "当前渠道不可执行此操作");
        }
    }

    private static long id(String raw) {
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException invalid) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "ID 超出有效范围");
        }
    }

    private <T> Result<T> reply(Replay<T> result) {
        response.setStatus(result.status());
        return Result.success(result.body());
    }
}
