package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewInvestmentService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import com.planloom.settings.service.GlobalSettingService;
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
    private final GlobalSettingService settings;
    private final IdentifierGenerator ids;

    @Override
    public List<Integer> currentIntervals() {
        return settings.read().repetitionIntervals();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public long open(long taskId, LocalDate date, Instant now, List<Integer> intervals) {
        long id = ids.nextId(taskId).longValue();
        sequences.openTaskSequence(id, taskId, date, ReviewSequence.encodeIntervals(intervals), now.toEpochMilli());
        return id;
    }

    @Override
    public boolean hasWholeLearningCompletion(long taskId) {
        return sequences.exists(Wrappers.<ReviewSequence>query().eq("task_id", taskId).isNull("learning_topic")
            .isNotNull("learning_content"));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void voidSequence(long sequenceId, Instant now) {
        sequences.voidTaskSequence(sequenceId, now.toEpochMilli());
    }

    @Override
    public List<ReviewSequenceVO> sequences(long taskId, LocalDate today, boolean web) {
        List<ReviewSequence> rows = sequences.taskSequences(taskId);
        if (rows.isEmpty()) {
            return List.of();
        }
        Map<Long, List<ReviewPass>> bySequence = passes.taskSequencePasses(
            rows.stream().map(ReviewSequence::id).toList().toString()).stream()
            .collect(Collectors.groupingBy(ReviewPass::getReviewSequenceId));
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual =
            investments.investments(rows.stream().map(ReviewSequence::id).collect(Collectors.toSet()));
        return rows.stream().sorted(Comparator.comparing(ReviewSequence::status))
            .map(row -> ReviewSequenceConverter.view(row, today, bySequence.getOrDefault(row.id(), List.of()), web,
                actual))
            .toList();
    }
}
