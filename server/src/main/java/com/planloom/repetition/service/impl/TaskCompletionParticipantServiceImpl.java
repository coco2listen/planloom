package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.ReviewRoundStateVO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.repetition.service.RepetitionSettingService;
import com.planloom.task.service.TaskCompletionParticipant;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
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
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public long open(long taskId, LocalDate date, Instant now, List<Integer> intervals) {
        long id = ids.nextId(taskId).longValue();
        sequences.insert(new ReviewSequence(id, taskId, ReviewSequenceStatus.ACTIVE, date, intervals.get(0),
            intervals.get(1), intervals.get(2), intervals.get(3), intervals.get(4), 0,
            now.toEpochMilli(), now.toEpochMilli()));
        return id;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void voidSequence(long sequenceId, long operation, Instant now) {
        ReviewSequence sequence = sequences.selectById(sequenceId);
        long version = sequence.version() + 1;
        sequences.update(Wrappers.<ReviewSequence>update().eq("id", sequenceId)
            .set("status", ReviewSequenceStatus.VOIDED.name()).set("version", version)
            .set("updated_at", now.toEpochMilli()));
        audit.revision(operation, "REVIEW_SEQUENCE", sequenceId, version, "status", sequence.status(),
            ReviewSequenceStatus.VOIDED);
    }

    @Override
    public List<ReviewSequenceVO> sequences(long taskId, LocalDate today) {
        List<ReviewSequence> rows = sequences.selectList(Wrappers.<ReviewSequence>query()
            .eq("task_id", taskId).orderByDesc("created_at", "id"));
        if (rows.isEmpty()) {
            return List.of();
        }
        Map<Long, List<ReviewPass>> bySequence = passes.selectList(Wrappers.<ReviewPass>query()
            .in("review_sequence_id", rows.stream().map(ReviewSequence::id).toList()).isNull("revoked_at")).stream()
            .collect(Collectors.groupingBy(ReviewPass::getReviewSequenceId));
        return rows.stream().map(row -> view(row, today, bySequence.getOrDefault(row.id(), List.of()))).toList();
    }

    private static ReviewSequenceVO view(ReviewSequence row, LocalDate today, List<ReviewPass> facts) {
        Map<Integer, ReviewPass> byRound = facts.stream()
            .collect(Collectors.toMap(ReviewPass::getRoundNo, Function.identity()));
        List<Integer> intervals = List.of(row.intervalDays1(), row.intervalDays2(), row.intervalDays3(),
            row.intervalDays4(), row.intervalDays5());
        List<ReviewRoundStateVO> rounds = new ArrayList<>(intervals.size());
        LocalDate baseline = row.baseBusinessDate();
        for (int index = 0; index < intervals.size(); index++) {
            int round = index + 1;
            int days = intervals.get(index);
            LocalDate due = baseline == null ? null : baseline.plusDays(days);
            ReviewPass passed = byRound.get(round);
            baseline = passed == null ? null : LocalDate.parse(passed.getCompletionBusinessDate());
            Long overdue = passed == null && due != null && today.isAfter(due)
                && row.status() == ReviewSequenceStatus.ACTIVE ? ChronoUnit.DAYS.between(due, today) : null;
            rounds.add(new ReviewRoundStateVO(round, days, due, overdue, baseline,
                passed == null ? null : Instant.ofEpochMilli(passed.getConfirmedAt())));
        }
        Instant voidedAt = row.status() == ReviewSequenceStatus.VOIDED ? Instant.ofEpochMilli(row.updatedAt()) : null;
        return new ReviewSequenceVO(Long.toString(row.id()), row.version(), row.status(), row.baseBusinessDate(),
            List.copyOf(rounds), voidedAt, List.of());
    }
}
