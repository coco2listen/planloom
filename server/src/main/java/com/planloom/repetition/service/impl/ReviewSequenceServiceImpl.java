package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.exception.VersionConflictField;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.dto.ReviewIntervalDTO;
import com.planloom.repetition.model.dto.UpdateReviewIntervalsDTO;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewSequenceService;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 事务内校验复习序列的版本、状态和有效达标，并记录修改。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Transactional(rollbackFor = RuntimeException.class)
public class ReviewSequenceServiceImpl implements ReviewSequenceService {
    /** 复习序列的审计实体类型。 */
    private static final String SEQUENCE = "REVIEW_SEQUENCE";
    /** 调整间隔的 operationId。 */
    private static final String UPDATE = "updateReviewSequenceIntervals";

    private final ReviewSequenceMapper sequences;
    private final ReviewPassMapper passes;
    private final AuditService audit;
    private final BusinessDayService days;
    private final Clock clock;

    @Override
    public ReviewSequenceVO pause(long id, String key, VersionedActionDTO request) {
        return transition(id, key, request, "pauseReviewSequence", ReviewSequenceStatus.ACTIVE,
            ReviewSequenceStatus.PAUSED);
    }

    @Override
    public ReviewSequenceVO resume(long id, String key, VersionedActionDTO request) {
        return transition(id, key, request, "resumeReviewSequence", ReviewSequenceStatus.PAUSED,
            ReviewSequenceStatus.ACTIVE);
    }

    @Override
    public ReviewSequenceVO updateIntervals(long id, String key, UpdateReviewIntervalsDTO request) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        Replay<ReviewSequenceVO> saved = replay(id, key, request, UPDATE, today);
        if (saved != null) {
            return saved.body();
        }

        ReviewSequence row = requireSequence(id);
        List<Integer> previous = List.of(row.intervalDays1(), row.intervalDays2(), row.intervalDays3(),
            row.intervalDays4(), row.intervalDays5());
        if (row.version() != request.baseVersion()) {
            List<VersionConflictField> conflicts = new ArrayList<>();
            for (ReviewIntervalDTO interval : request.intervals()) {
                String field = intervalField(interval.round());
                audit.source(SEQUENCE, id, field, request.baseVersion())
                    .ifPresent(source -> conflicts.add(new VersionConflictField(field,
                        FieldValue.integer(previous.get(interval.round() - 1)),
                        JsonNullable.of(FieldValue.integer(interval.days())), source)));
            }
            throw versionConflict(row, conflicts);
        }
        if (row.status() != ReviewSequenceStatus.ACTIVE && row.status() != ReviewSequenceStatus.PAUSED) {
            throw invalidTransition(row.status());
        }
        List<ReviewPass> facts = validPasses(id);
        Set<Integer> completed = facts.stream().map(ReviewPass::getRoundNo).collect(Collectors.toSet());
        Set<Integer> submitted = new HashSet<>();
        List<ReviewIntervalDTO> changes = new ArrayList<>();
        for (ReviewIntervalDTO interval : request.intervals()) {
            int round = interval.round();
            if (!submitted.add(round)) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "轮次重复",
                    problem -> problem.setFieldErrors(List.of(new FieldError("intervals", "同一轮只能提交一次"))));
            }
            if (completed.contains(round)) {
                throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, "已达标的复习间隔已锁定",
                    problem -> problem.setLockedFields(List.of(
                        new FieldError(intervalField(round), "该轮已确认达标"))));
            }
            if (!previous.get(round - 1).equals(interval.days())) {
                changes.add(interval);
            }
        }

        long operation = audit.operation(UPDATE, false, now);
        if (!changes.isEmpty()) {
            long version = row.version() + 1;
            UpdateWrapper<ReviewSequence> update = update(id, version, now);
            for (ReviewIntervalDTO change : changes) {
                int round = change.round();
                update.set("interval_days_" + round, change.days());
                audit.revision(operation, SEQUENCE, id, version, intervalField(round),
                    previous.get(round - 1), change.days());
            }
            sequences.update(update);
            row = requireSequence(id);
        }
        audit.record(key, UPDATE, false, request, id, HttpStatus.OK.value(), SEQUENCE, id, operation, now);
        return ReviewSequenceConverter.view(row, today, facts, true);
    }

    private ReviewSequenceVO transition(long id, String key, VersionedActionDTO request, String action,
        ReviewSequenceStatus expected, ReviewSequenceStatus target) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        Replay<ReviewSequenceVO> saved = replay(id, key, request, action, today);
        if (saved != null) {
            return saved.body();
        }

        ReviewSequence row = requireSequence(id);
        if (row.version() != request.baseVersion()) {
            throw versionConflict(row, List.of());
        }
        if (row.status() != expected) {
            throw invalidTransition(row.status());
        }
        long operation = audit.operation(action, false, now);
        long version = row.version() + 1;
        sequences.update(update(id, version, now).set("status", target.name()));
        audit.revision(operation, SEQUENCE, id, version, "status", row.status(), target);
        audit.record(key, action, false, request, id, HttpStatus.OK.value(), SEQUENCE, id, operation, now);
        return ReviewSequenceConverter.view(requireSequence(id), today, validPasses(id), true);
    }

    private Replay<ReviewSequenceVO> replay(long id, String key, Object request, String action, LocalDate today) {
        return audit.replay(key, action, false, request, id, saved -> ReviewSequenceConverter.view(
            requireSequence(saved.resourceId()), today, validPasses(saved.resourceId()), true));
    }

    private static UpdateWrapper<ReviewSequence> update(long id, long version, Instant now) {
        return Wrappers.<ReviewSequence>update().eq("id", id).set("version", version)
            .set("updated_at", now.toEpochMilli());
    }

    private List<ReviewPass> validPasses(long id) {
        return passes.selectList(Wrappers.<ReviewPass>query().eq("review_sequence_id", id).isNull("revoked_at"));
    }

    private ReviewSequence requireSequence(long id) {
        ReviewSequence row = sequences.selectById(id);
        if (row != null) {
            return row;
        }
        if (audit.deleted(SEQUENCE, id)) {
            throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "复习序列已删除");
        }
        throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "复习序列不存在");
    }

    private static String intervalField(int round) {
        return "round" + round + "Days";
    }

    private static BusinessException versionConflict(ReviewSequence row, List<VersionConflictField> conflicts) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "复习序列已更新，请刷新后重试",
            problem -> problem.setVersionConflict(
                new VersionConflict(row.version(), VersionConflict.OperationEnum.MODIFY, conflicts)));
    }

    private static BusinessException invalidTransition(ReviewSequenceStatus current) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, "复习序列当前状态不允许此操作",
            problem -> problem.setCurrentStatus(current.name()));
    }
}
