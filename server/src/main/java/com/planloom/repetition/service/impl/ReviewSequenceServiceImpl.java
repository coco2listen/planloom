package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.WriteReceipt;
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
import com.planloom.repetition.model.dto.AppendReviewRoundDTO;
import com.planloom.repetition.model.dto.RecordTaskLearningCompletionDTO;
import com.planloom.repetition.model.dto.ReviewIntervalDTO;
import com.planloom.repetition.model.dto.UpdateReviewIntervalsDTO;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewSequenceService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.mapper.TaskMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.enums.TaskStatus;
import com.planloom.task.service.TaskCompletionParticipant;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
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
    /** 同一任务的主题按去除 Unicode 首尾空白后的名称辨识。 */
    private static final Pattern TOPIC_EDGE_SPACE = Pattern.compile("(?U)^\\s+|\\s+$");

    private final ReviewSequenceMapper sequences;
    private final ReviewPassMapper passes;
    private final AuditService audit;
    private final BusinessDayService days;
    private final Clock clock;
    private final TaskMapper tasks;
    private final TaskCompletionParticipant completion;
    private final IdentifierGenerator ids;

    @Override
    public LearningRecord recordLearning(long taskId, RecordTaskLearningCompletionDTO request, boolean mcp) {
        Task task = tasks.selectActiveById(taskId);
        if (task == null) {
            if (tasks.wasDeleted(taskId)) {
                throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "任务已删除");
            }
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "任务不存在");
        }
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        String topic = request.topic() == null ? null : TOPIC_EDGE_SPACE.matcher(request.topic()).replaceAll("");
        QueryWrapper<ReviewSequence> scope = Wrappers.<ReviewSequence>query().eq("task_id", taskId);
        if (topic == null) {
            scope.isNull("learning_topic");
        } else {
            scope.eq("learning_topic", topic);
        }
        ReviewSequence existing = sequences.selectOne(scope.ne("status", ReviewSequenceStatus.VOIDED.name())
            .orderByDesc("learning_content IS NOT NULL", "created_at", "id").last("LIMIT 1"));
        List<ReviewPass> facts = existing == null ? List.of() : validPasses(existing.id());
        if (existing != null && request.content().equals(existing.learningContent())
            && request.businessDate().equals(existing.reviewBaseDate())) {
            return new LearningRecord(ReviewSequenceConverter.view(existing, today, facts, !mcp), false);
        }
        if (request.businessDate().isAfter(today) || task.status() == TaskStatus.CANCELLED) {
            throw BusinessException.legacyUnprocessableContent(ProblemCode.FIELD_NOT_APPLICABLE,
                "已取消任务或未来业务日不能记录学习完成");
        }
        if (existing != null && existing.learningContent() != null) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, "该学习范围已有完成记录",
                problem -> problem.setLockedFields(List.of(new FieldError("learningCompletion", "该范围已保留学习史"))));
        }
        if (facts.stream()
            .anyMatch(pass -> LocalDate.parse(pass.getCompletionBusinessDate()).isBefore(request.businessDate()))) {
            throw BusinessException.legacyUnprocessableContent(ProblemCode.FIELD_NOT_APPLICABLE,
                "学习完成日期晚于已有复习完成日期");
        }
        boolean created = existing == null;
        long operation = audit.operation("recordTaskLearningCompletion", mcp, now);
        long id = created ? ids.nextId(taskId).longValue() : existing.id();
        long version = created ? 0 : existing.version() + 1;
        if (created) {
            sequences.insert(new ReviewSequence(id, taskId, ReviewSequenceStatus.ACTIVE, null, request.businessDate(),
                ReviewSequence.encodeIntervals(completion.currentIntervals()), topic, request.content(), false,
                version, now.toEpochMilli(), now.toEpochMilli()));
        } else {
            sequences.update(update(id, version, now).set("learning_business_date", request.businessDate().toString())
                .set("learning_content", request.content()));
        }
        if (created || !existing.reviewBaseDate().equals(request.businessDate())) {
            audit.revision(operation, SEQUENCE, id, version, "baseBusinessDate",
                created ? null : existing.reviewBaseDate(), request.businessDate());
        }
        if (topic != null) {
            audit.revision(operation, SEQUENCE, id, version, "learningTopic", null, topic);
        }
        audit.revision(operation, SEQUENCE, id, version, "learningContent", null, request.content());
        return new LearningRecord(ReviewSequenceConverter.view(requireSequence(id), today, facts, !mcp), created);
    }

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
        WriteReceipt receipt = new WriteReceipt(audit, key, UPDATE, false, request, id);
        return receipt.write(saved -> sequenceView(saved.resourceId(), today), () -> {
            ReviewSequence row = requireSequence(id);
            List<Integer> previous = row.intervals();
            validateRoundNumbers(request, previous.size());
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

            long operation = receipt.operation(now);
            if (!changes.isEmpty()) {
                long version = row.version() + 1;
                List<Integer> updated = new ArrayList<>(previous);
                for (ReviewIntervalDTO change : changes) {
                    int round = change.round();
                    updated.set(round - 1, change.days());
                    audit.revision(operation, SEQUENCE, id, version, intervalField(round),
                        previous.get(round - 1), change.days());
                }
                sequences
                    .update(update(id, version, now).set("interval_days", ReviewSequence.encodeIntervals(updated)));
            }
            ReviewSequence saved = changes.isEmpty() ? row : requireSequence(id);
            return receipt.saveAndRead(HttpStatus.OK.value(), SEQUENCE, id, operation, now,
                () -> ReviewSequenceConverter.view(saved, today, facts, true));
        }).body();
    }

    @Override
    public ReviewSequenceVO appendRound(long id, AppendReviewRoundDTO request) {
        ReviewSequence row = requireSequence(id);
        checkVersion(row, request.baseVersion());
        if (row.status() == ReviewSequenceStatus.VOIDED || row.manuallyEnded()) {
            throw invalidTransition(row.status());
        }
        Instant now = clock.instant();
        long operation = audit.operation("appendReviewRound", false, now);
        long version = row.version() + 1;
        List<Integer> intervals = new ArrayList<>(row.intervals());
        intervals.add(request.days());
        ReviewSequenceStatus status = row.status() == ReviewSequenceStatus.ENDED
            ? ReviewSequenceStatus.ACTIVE : row.status();
        sequences.update(update(id, version, now).set("interval_days", ReviewSequence.encodeIntervals(intervals))
            .set("status", status.name()));
        audit.revision(operation, SEQUENCE, id, version, intervalField(intervals.size()), null, request.days());
        audit.revision(operation, SEQUENCE, id, version, "reviewRoundCount", intervals.size() - 1, intervals.size());
        if (row.status() != status) {
            audit.revision(operation, SEQUENCE, id, version, "status", row.status(), status);
        }
        return sequenceView(id, days.currentDate(now));
    }

    @Override
    public ReviewSequenceVO end(long id, VersionedActionDTO request) {
        ReviewSequence row = requireSequence(id);
        checkVersion(row, request.baseVersion());
        if (row.status() != ReviewSequenceStatus.ACTIVE && row.status() != ReviewSequenceStatus.PAUSED) {
            throw invalidTransition(row.status());
        }
        Instant now = clock.instant();
        long operation = audit.operation("endReviewSequence", false, now);
        long version = row.version() + 1;
        sequences.update(update(id, version, now).set("status", ReviewSequenceStatus.ENDED.name())
            .set("manually_ended", true));
        audit.revision(operation, SEQUENCE, id, version, "status", row.status(), ReviewSequenceStatus.ENDED);
        return sequenceView(id, days.currentDate(now));
    }

    private static void checkVersion(ReviewSequence sequence, long version) {
        if (sequence.version() != version) {
            throw versionConflict(sequence, List.of());
        }
    }

    private static void validateRoundNumbers(UpdateReviewIntervalsDTO request, int lastRound) {
        if (request.intervals().stream().anyMatch(interval -> interval.round() > lastRound)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "复习轮次不存在",
                problem -> problem.setFieldErrors(List.of(new FieldError("intervals", "只能调整序列已有轮次"))));
        }
    }

    private ReviewSequenceVO transition(long id, String key, VersionedActionDTO request, String action,
        ReviewSequenceStatus expected, ReviewSequenceStatus target) {
        Instant now = clock.instant();
        LocalDate today = days.currentDate(now);
        WriteReceipt receipt = new WriteReceipt(audit, key, action, false, request, id);
        return receipt.write(saved -> sequenceView(saved.resourceId(), today), () -> {
            ReviewSequence row = requireSequence(id);
            checkVersion(row, request.baseVersion());
            if (row.status() != expected) {
                throw invalidTransition(row.status());
            }
            long operation = receipt.operation(now);
            long version = row.version() + 1;
            sequences.update(update(id, version, now).set("status", target.name()));
            audit.revision(operation, SEQUENCE, id, version, "status", row.status(), target);
            return receipt.saveAndRead(HttpStatus.OK.value(), SEQUENCE, id, operation, now,
                () -> sequenceView(id, today));
        }).body();
    }

    private ReviewSequenceVO sequenceView(long id, LocalDate today) {
        return ReviewSequenceConverter.view(requireSequence(id), today, validPasses(id), true);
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
        return VersionConflict.failure("复习序列已更新，请刷新后重试", row.version(),
            VersionConflict.OperationEnum.MODIFY, conflicts);
    }

    private static BusinessException invalidTransition(ReviewSequenceStatus current) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, "复习序列当前状态不允许此操作",
            problem -> problem.setCurrentStatus(current.name()));
    }
}
