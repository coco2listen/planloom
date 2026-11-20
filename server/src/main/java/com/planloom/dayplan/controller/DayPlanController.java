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
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequiredArgsConstructor
public class DayPlanController {
    private final HttpServletResponse response;
    private final DayPlanService service;
    private final HttpServletRequest request;

    @McpTool("get_day_plan")
    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/days/{businessDate}",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<DayPlanVO> getDayPlan(
            @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return Result.success(service.dayPlan(date, mcp()));
    }

    @McpTool("get_draft")
    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/days/{businessDate}/draft",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<DraftVO> getDraft(
            @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return Result.success(service.draft(date, mcp()));
    }

    @McpTool("list_draft_revisions")
    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/days/{businessDate}/draft-revisions",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<DraftHistoryPageVO> listDraftRevisions(
            @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @Valid @RequestParam(value = "status", required = false) @Nullable DraftStatus status,
            @Valid @RequestParam(value = "before", required = false) @Nullable String before,
            @Min(value = 1) @Max(value = 10) @Valid @RequestParam(value = "limit", required = false, defaultValue = "3") Integer limit) {
        return Result.success(service.draftHistory(date, status, before, limit));
    }

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/days/{businessDate}/plan-versions",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<PlanVersionPageVO> listPlanVersions(
            @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @Valid @RequestParam(value = "before", required = false) @Nullable String before,
            @Min(value = 1) @Max(value = 200) @Valid @RequestParam(value = "limit", required = false, defaultValue = "50") Integer limit) {
        require(false);
        return Result.success(service.planHistory(date, before, limit));
    }

    @McpTool(value = "replace_draft", mcpOnly = true)
    @RequestMapping(
        method = RequestMethod.PUT,
        value = "/api/days/{businessDate}/draft",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DraftVO> replaceDraft(
            @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody ReplaceDraftDTO input) {
        require(true);
        return reply(service.replaceDraft(date, key, input));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/drafts/{draftId}/items",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DraftVO> createDraftItem(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody CreateDraftItemDTO input) {
        require(false);
        return reply(service.createDraftItem(id(draft), key, input));
    }

    @RequestMapping(
        method = RequestMethod.PATCH,
        value = "/api/drafts/{draftId}/items/{planItemId}",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DraftVO> updateDraftItem(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdateDraftItemDTO input) {
        require(false);
        return reply(service.updateDraftItem(id(draft), id(item), key, input));
    }

    @RequestMapping(
        method = RequestMethod.DELETE,
        value = "/api/drafts/{draftId}/items/{planItemId}",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<DraftVO> deleteDraftItem(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
            @NotNull @Min(value = 0L) @Valid @RequestParam(value = "baseDraftVersion", required = true) Long base,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key) {
        require(false);
        return reply(service.deleteDraftItem(id(draft), id(item), base, key));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/drafts/{draftId}/publish",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<FormalPlanSummaryVO> publishDraft(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody PublishDraftDTO input) {
        require(false);
        return reply(service.publish(id(draft), key, input));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/drafts/{draftId}/reject",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DraftRecordVO> rejectDraft(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("draftId") String draft,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody RejectDraftDTO input) {
        require(false);
        return reply(service.reject(id(draft), key, input));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/days/{businessDate}/plan-items",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DayPlanItemVO> createPlanItem(
            @PathVariable("businessDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody CreatePlanItemDTO input) {
        require(false);
        return reply(service.createPlanItem(date, key, input));
    }

    @RequestMapping(
        method = RequestMethod.PATCH,
        value = "/api/plan-items/{planItemId}",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<DayPlanItemVO> updatePlanItem(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("planItemId") String item,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdatePlanItemDTO input) {
        require(false);
        return reply(service.updatePlanItem(id(item), key, input));
    }

    @RequestMapping(
        method = RequestMethod.DELETE,
        value = "/api/plan-items/{planItemId}",
        produces = { "application/json", "application/problem+json" }
    )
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
