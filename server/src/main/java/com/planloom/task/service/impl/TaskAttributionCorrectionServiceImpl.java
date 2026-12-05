package com.planloom.task.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.task.model.dto.CorrectTaskAttributionDTO;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.vo.AttributionCorrectionPreviewVO;
import com.planloom.task.model.vo.TaskAttributionCorrectionSegmentsVO;
import com.planloom.task.model.vo.TaskAttributionWriteOutcomeVO;
import com.planloom.task.model.vo.TaskAttributionWriteOutcomeVO.Outcome;
import com.planloom.task.service.AttributionCorrectionServiceSupport;
import com.planloom.task.service.AttributionCorrectionServiceSupport.Plan;
import com.planloom.task.service.AttributionCorrectionServiceSupport.Scope;
import com.planloom.task.service.TaskAttributionCorrectionService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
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

    private final AttributionCorrectionServiceSupport executor;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public AttributionCorrectionPreviewVO preview(long id, CorrectTaskAttributionDTO request) {
        Scope scope = scope(request.dateFrom(), request.dateTo(), request.fromGoalId(), request.toGoalId());
        List<Task> path = executor.requirePath(id);
        return executor.plan(path, scope, clock.instant()).preview();
    }

    @Override
    @Transactional(readOnly = true)
    public TaskAttributionCorrectionSegmentsVO current(long id, LocalDate from, LocalDate to) {
        return executor.current(id, from, to);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public TaskAttributionWriteOutcomeVO correct(long id, CorrectTaskAttributionDTO request) {
        Scope scope = scope(request.dateFrom(), request.dateTo(), request.fromGoalId(), request.toGoalId());
        Instant now = clock.instant();
        List<Task> path = executor.requirePath(id);
        Plan plan = executor.plan(path, scope, now);
        long correction = plan.apply().getAsLong();
        return applied(correction);
    }

    private TaskAttributionWriteOutcomeVO applied(long correctionId) {
        return new TaskAttributionWriteOutcomeVO(Outcome.APPLIED, executor.applied(correctionId));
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

    private static BusinessException invalid(List<FieldError> errors) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请求字段无效",
            problem -> problem.setFieldErrors(errors));
    }
}
