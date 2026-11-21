package com.planloom.task.service.impl;

import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.VersionConflict;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.pendingchange.service.PendingChangeService.Proposal;
import com.planloom.task.model.dto.AttributionCorrectionScopeDTO;
import com.planloom.task.model.dto.CorrectTaskAttributionDTO;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.vo.AttributionCorrectionPreviewVO;
import com.planloom.task.model.vo.TaskAttributionWriteOutcomeVO;
import com.planloom.task.model.vo.TaskAttributionWriteOutcomeVO.Outcome;
import com.planloom.task.service.AttributionCorrectionExecutor;
import com.planloom.task.service.AttributionCorrectionExecutor.Plan;
import com.planloom.task.service.AttributionCorrectionExecutor.Scope;
import com.planloom.task.service.TaskAttributionCorrectionService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 任务详情中的 Web 确认和 MCP 历史归属更正提议入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class TaskAttributionCorrectionServiceImpl implements TaskAttributionCorrectionService {
    /** 幂等与审计使用的正式操作名。 */
    private static final String OPERATION = "correctTaskAttributionHistory";

    private final AttributionCorrectionExecutor executor;
    private final PendingChangeService pending;
    private final AuditService audit;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public AttributionCorrectionPreviewVO preview(long id, AttributionCorrectionScopeDTO request) {
        Scope scope = scope(request.dateFrom(), request.dateTo(), request.fromGoalId(), request.toGoalId());
        List<Task> path = executor.requirePath(id);
        requireVersion(path.getFirst(), request.baseVersion(), false);
        return executor.plan(path, scope, clock.instant()).preview();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskAttributionWriteOutcomeVO correct(long id, CorrectTaskAttributionDTO request, String key, boolean mcp) {
        validateChannel(request, mcp);
        Scope scope = scope(request.dateFrom(), request.dateTo(), request.fromGoalId(), request.toGoalId());
        Long supersedes = optionalId(request.supersedesPendingChangeId(), "supersedesPendingChangeId");
        Replay<TaskAttributionWriteOutcomeVO> replay = audit.replay(key, OPERATION, mcp, request, id,
            saved -> mcp ? proposal(pending.get(saved.resourceId(), true)) : applied(saved.resourceId()));
        if (replay != null) {
            return replay.body();
        }
        Instant now = clock.instant();
        List<Task> path = executor.requirePath(id);
        requireVersion(path.getFirst(), request.baseVersion(), !mcp);
        Plan plan = executor.plan(path, scope, now);
        if (mcp) {
            Proposal proposal = new Proposal(executor.type(), PendingChangeTargetType.TASK, id,
                request.aiNote(), supersedes, OPERATION, key, request, id);
            return proposal(pending.propose(proposal, scope, plan.proposal(id), now));
        }
        if (!request.previewBasis().equals(plan.preview().previewBasis())) {
            throw outdated();
        }
        long operation = audit.operation(OPERATION, false, now);
        long correction = plan.apply().applyAsLong(operation);
        audit.record(key, OPERATION, false, request, id, HttpStatus.OK.value(), "ATTRIBUTION_CORRECTION", correction,
            operation, now);
        return applied(correction);
    }

    private TaskAttributionWriteOutcomeVO applied(long correctionId) {
        return new TaskAttributionWriteOutcomeVO(Outcome.APPLIED, executor.applied(correctionId), null);
    }

    private static TaskAttributionWriteOutcomeVO proposal(PendingChangeVO change) {
        return new TaskAttributionWriteOutcomeVO(Outcome.PENDING_CHANGE, null, change);
    }

    private static void requireVersion(Task task, long version, boolean verifying) {
        if (task.version() == version) {
            return;
        }
        if (verifying) {
            throw outdated();
        }
        throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "任务已更新，请刷新后重试",
            problem -> problem.setVersionConflict(
                new VersionConflict(task.version(), VersionConflict.OperationEnum.MODIFY, List.of())));
    }

    private static Scope scope(LocalDate from, LocalDate to, String original, JsonNullable<String> destination) {
        if (destination == null || !destination.isPresent()) {
            throw invalid(List.of(new FieldError("toGoalId", "请选择新目标或不归属任何目标")));
        }
        return new Scope(from, to, optionalId(original, "fromGoalId"), optionalId(destination.get(), "toGoalId"));
    }

    private static Long optionalId(String value, String field) {
        if (value == null) {
            return null;
        }
        try {
            return Long.valueOf(value);
        } catch (NumberFormatException e) {
            throw invalid(List.of(new FieldError(field, "资源标识无效")));
        }
    }

    private static BusinessException outdated() {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.PREVIEW_OUTDATED, "预览已过期，请重新预览");
    }

    private static void validateChannel(CorrectTaskAttributionDTO request, boolean mcp) {
        List<FieldError> errors = new ArrayList<>();
        if (mcp && request.previewBasis() != null) {
            errors.add(new FieldError("previewBasis", "MCP 不允许提交此字段"));
        }
        if (!mcp) {
            if (request.previewBasis() == null) {
                errors.add(new FieldError("previewBasis", "请先预览本次变更"));
            }
            if (request.aiNote() != null) {
                errors.add(new FieldError("aiNote", "Web 不允许提交此字段"));
            }
            if (request.supersedesPendingChangeId() != null) {
                errors.add(new FieldError("supersedesPendingChangeId", "Web 不允许提交此字段"));
            }
        }
        if (!errors.isEmpty()) {
            throw invalid(errors);
        }
    }

    private static BusinessException invalid(List<FieldError> errors) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请求字段无效",
            problem -> problem.setFieldErrors(errors));
    }
}
