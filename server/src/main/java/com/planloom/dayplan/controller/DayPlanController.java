package com.planloom.dayplan.controller;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.result.Result;
import com.planloom.config.SecurityConfig;
import com.planloom.dayplan.service.DayPlanService;
import com.planloom.generated.api.DayplanApi;
import com.planloom.generated.model.*;
import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class DayPlanController implements DayplanApi {
    private final DayPlanService service;
    private final HttpServletRequest request;

    @Override
    public ResponseEntity<Result<DayPlanVO>> getDayPlan(LocalDate date) {
        return ResponseEntity.ok(Result.success(service.dayPlan(date, mcp())));
    }

    @Override
    public ResponseEntity<Result<DraftVO>> getDraft(LocalDate date) {
        return ResponseEntity.ok(Result.success(service.draft(date, mcp())));
    }

    @Override
    public ResponseEntity<Result<DraftHistoryPageVO>> listDraftRevisions(LocalDate date, DraftStatus status,
                                                                        String before, Integer limit) {
        return ResponseEntity.ok(Result.success(service.draftHistory(date, status, before, limit)));
    }

    @Override
    public ResponseEntity<Result<PlanVersionPageVO>> listPlanVersions(LocalDate date, String before, Integer limit) {
        require(false);
        return ResponseEntity.ok(Result.success(service.planHistory(date, before, limit)));
    }

    @Override
    public ResponseEntity<Result<DraftVO>> replaceDraft(LocalDate date, String key, ReplaceDraftDTO input) {
        require(true);
        return reply(service.replaceDraft(date, key, input));
    }

    @Override
    public ResponseEntity<Result<DraftVO>> createDraftItem(String draft, String key, CreateDraftItemDTO input) {
        require(false);
        return reply(service.createDraftItem(id(draft), key, input));
    }

    @Override
    public ResponseEntity<Result<DraftVO>> updateDraftItem(String draft, String item, String key,
                                                           UpdateDraftItemDTO input) {
        require(false);
        return reply(service.updateDraftItem(id(draft), id(item), key, input));
    }

    @Override
    public ResponseEntity<Result<DraftVO>> deleteDraftItem(String draft, String item, Long base, String key) {
        require(false);
        return reply(service.deleteDraftItem(id(draft), id(item), base, key));
    }

    @Override
    public ResponseEntity<Result<FormalPlanSummaryVO>> publishDraft(String draft, String key, PublishDraftDTO input) {
        require(false);
        return reply(service.publish(id(draft), key, input));
    }

    @Override
    public ResponseEntity<Result<DraftRecordVO>> rejectDraft(String draft, String key, RejectDraftDTO input) {
        require(false);
        return reply(service.reject(id(draft), key, input));
    }

    @Override
    public ResponseEntity<Result<DayPlanItemVO>> createPlanItem(LocalDate date, String key, CreatePlanItemDTO input) {
        require(false);
        return reply(service.createPlanItem(date, key, input));
    }

    @Override
    public ResponseEntity<Result<DayPlanItemVO>> updatePlanItem(String item, String key, UpdatePlanItemDTO input) {
        require(false);
        return reply(service.updatePlanItem(id(item), key, input));
    }

    @Override
    public ResponseEntity<Result<FormalPlanSummaryVO>> deletePlanItem(String item, Long base, String key) {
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

    private static <T> ResponseEntity<Result<T>> reply(Replay<T> result) {
        return ResponseEntity.status(result.status()).body(Result.success(result.body()));
    }
}
