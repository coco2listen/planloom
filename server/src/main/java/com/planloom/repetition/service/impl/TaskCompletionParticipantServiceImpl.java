package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewInvestmentService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.repetition.service.RepetitionSettingService;
import com.planloom.task.service.TaskCompletionParticipant;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 开启、作废和读取任务完成确认关联的复习序列。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TaskCompletionParticipantServiceImpl implements TaskCompletionParticipant {
    private final ReviewSequenceMapper sequences;
    private final ReviewPassMapper passes;
    private final ReviewInvestmentService investments;
    private final RepetitionSettingService settings;
    private final IdentifierGenerator ids;
    private final AuditService audit;

    @Override
    public List<Integer> currentIntervals() {
        RepetitionSettingsVO defaults = settings.defaults();
        return List.of(defaults.round1Days(), defaults.round2Days(), defaults.round3Days(), defaults.round4Days(),
            defaults.round5Days());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public long open(long taskId, long operation, LocalDate date, Instant now, List<Integer> intervals) {
        long id = ids.nextId(taskId).longValue();
        sequences.insert(new ReviewSequence(id, taskId, ReviewSequenceStatus.ACTIVE, date, null,
            ReviewSequence.encodeIntervals(intervals),
            null, null, false, 0,
            now.toEpochMilli(), now.toEpochMilli()));
        audit.revision(operation, "REVIEW_SEQUENCE", id, 0, "baseBusinessDate", null, date);
        return id;
    }

    @Override
    public boolean hasWholeLearningCompletion(long taskId) {
        return sequences.exists(Wrappers.<ReviewSequence>query().eq("task_id", taskId).isNull("learning_topic")
            .isNotNull("learning_content"));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void voidSequence(long sequenceId, long operation, Instant now) {
        ReviewSequence sequence = sequences.selectById(sequenceId);
        long version = sequence.version() + 1;
        sequences.update(Wrappers.<ReviewSequence>update().eq("id", sequenceId)
            .set("status", ReviewSequenceStatus.VOIDED.name()).set("manually_ended", false).set("version", version)
            .set("updated_at", now.toEpochMilli()));
        audit.revision(operation, "REVIEW_SEQUENCE", sequenceId, version, "status", sequence.status(),
            ReviewSequenceStatus.VOIDED);
    }

    @Override
    public List<ReviewSequenceVO> sequences(long taskId, LocalDate today, boolean web) {
        List<ReviewSequence> rows = sequences.selectList(Wrappers.<ReviewSequence>query()
            .eq("task_id", taskId).orderByDesc("created_at", "id"));
        if (rows.isEmpty()) {
            return List.of();
        }
        Map<Long, List<ReviewPass>> bySequence = passes.selectList(Wrappers.<ReviewPass>query()
            .in("review_sequence_id", rows.stream().map(ReviewSequence::id).toList()).isNull("revoked_at")).stream()
            .collect(Collectors.groupingBy(ReviewPass::getReviewSequenceId));
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual =
            investments.investments(rows.stream().map(ReviewSequence::id).collect(Collectors.toSet()));
        return rows.stream().sorted(Comparator.comparing(ReviewSequence::status))
            .map(row -> ReviewSequenceConverter.view(row, today, bySequence.getOrDefault(row.id(), List.of()), web,
                actual))
            .toList();
    }
}
