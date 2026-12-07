package com.planloom.repetition.model.converter;

import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.RepetitionResponseVO.LearningCompletionVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewRoundStateVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

public final class ReviewSequenceConverter {
    private ReviewSequenceConverter() {}

    public static ReviewSequenceVO view(ReviewSequence row, LocalDate today, List<ReviewPass> facts, boolean web) {
        return view(row, today, facts, web, Map.of());
    }

    public static ReviewSequenceVO view(ReviewSequence row, LocalDate today, List<ReviewPass> facts, boolean web,
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual) {
        Instant voidedAt = row.status() == ReviewSequenceStatus.VOIDED ? Instant.ofEpochMilli(row.updatedAt()) : null;
        ReviewSequenceStatus status = status(row, facts);
        List<String> actions = web ? switch (status) {
            case ACTIVE -> List.of("PAUSE", "ADJUST_INTERVALS", "APPEND_ROUND", "END");
            case PAUSED -> List.of("RESUME", "ADJUST_INTERVALS", "APPEND_ROUND", "END");
            case ENDED -> row.status() == ReviewSequenceStatus.ENDED ? List.of() : List.of("APPEND_ROUND");
            case VOIDED -> List.of();
        } : List.of();
        LearningCompletionVO learning = row.learningContent() == null ? null
            : new LearningCompletionVO(row.learningTopic(), row.learningContent());
        List<ReviewRoundStateVO> rounds = rounds(row, today, facts).stream()
            .map(state -> state
                .withInvestments(actual.getOrDefault(new ReviewRoundKey(row.id(), state.round()), List.of())))
            .toList();
        return new ReviewSequenceVO(Long.toString(row.id()), status, row.baseBusinessDate(),
            learning, rounds, voidedAt, actions);
    }

    public static ReviewSequenceStatus status(ReviewSequence row, List<ReviewPass> facts) {
        if (row.status() == ReviewSequenceStatus.ACTIVE && facts.size() == row.intervals().size()) {
            return ReviewSequenceStatus.ENDED;
        }
        return row.status();
    }

    public static List<ReviewRoundStateVO> rounds(ReviewSequence row, LocalDate today, List<ReviewPass> facts) {
        Map<Integer, ReviewPass> byRound = facts.stream()
            .collect(Collectors.toMap(ReviewPass::getRoundNo, Function.identity()));
        List<Integer> intervals = row.intervals();
        List<ReviewRoundStateVO> rounds = new ArrayList<>(intervals.size());
        LocalDate baseline = row.baseBusinessDate();
        for (int index = 0; index < intervals.size(); index++) {
            int round = index + 1;
            int days = intervals.get(index);
            LocalDate due = baseline == null ? null : baseline.plusDays(days);
            ReviewPass passed = byRound.get(round);
            baseline = passed == null ? null : passed.effectiveCompletionDate();
            Long overdue = passed == null && due != null && today.isAfter(due)
                && row.status() == ReviewSequenceStatus.ACTIVE ? ChronoUnit.DAYS.between(due, today) : null;
            rounds.add(new ReviewRoundStateVO(round, days, due, overdue, baseline,
                passed == null ? null : Instant.ofEpochMilli(passed.getConfirmedAt()), List.of()));
        }
        return List.copyOf(rounds);
    }
}
