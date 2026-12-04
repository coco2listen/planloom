package com.planloom.repetition.model.converter;

import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.LearningCompletionVO;
import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.ReviewRoundStateVO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 根据序列间隔与有效达标记录计算复习轮次。
 *
 * @author silas
 * @since 2026-11-21
 */
public final class ReviewSequenceConverter {
    private ReviewSequenceConverter() {}

    /**
     * 根据业务日期和有效达标记录组装复习序列。
     *
     * @param row 复习序列
     * @param today 查询所用的业务日期
     * @param facts 此序列有效的达标记录
     * @param web 是否返回 Web 专属写操作
     * @return 渠道可见的序列
     */
    public static ReviewSequenceVO view(ReviewSequence row, LocalDate today, List<ReviewPass> facts, boolean web) {
        return view(row, today, facts, web, Map.of());
    }

    /**
     * 根据计划、达标和实际投入组装复习序列。
     *
     * @param row 复习序列
     * @param today 当前业务日期
     * @param facts 有效达标记录
     * @param web 是否公开 Web 操作
     * @param actual 按轮次索引的实际投入
     * @return 渠道可见的序列
     */
    public static ReviewSequenceVO view(ReviewSequence row, LocalDate today, List<ReviewPass> facts, boolean web,
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual) {
        Instant voidedAt = row.status() == ReviewSequenceStatus.VOIDED ? Instant.ofEpochMilli(row.updatedAt()) : null;
        List<String> actions = web ? switch (row.status()) {
            case ACTIVE -> List.of("PAUSE", "ADJUST_INTERVALS", "APPEND_ROUND", "END");
            case PAUSED -> List.of("RESUME", "ADJUST_INTERVALS", "APPEND_ROUND", "END");
            case ENDED -> row.manuallyEnded() ? List.of() : List.of("APPEND_ROUND");
            case VOIDED -> List.of();
        } : List.of();
        LearningCompletionVO learning = row.learningContent() == null ? null
            : new LearningCompletionVO(row.learningTopic(), row.learningContent());
        List<ReviewRoundStateVO> rounds = rounds(row, today, facts).stream()
            .map(state -> state
                .withInvestments(actual.getOrDefault(new ReviewRoundKey(row.id(), state.round()), List.of())))
            .toList();
        return new ReviewSequenceVO(Long.toString(row.id()), row.version(), row.status(), row.reviewBaseDate(),
            learning, rounds, voidedAt, actions);
    }

    /**
     * 从每次达标的业务日期依次推导下一轮到期日。
     *
     * @param row 复习序列
     * @param today 用于计算逾期的业务日期
     * @param facts 此序列有效的达标记录
     * @return 按轮排列的状态
     */
    public static List<ReviewRoundStateVO> rounds(ReviewSequence row, LocalDate today, List<ReviewPass> facts) {
        Map<Integer, ReviewPass> byRound = facts.stream()
            .collect(Collectors.toMap(ReviewPass::getRoundNo, Function.identity()));
        List<Integer> intervals = row.intervals();
        List<ReviewRoundStateVO> rounds = new ArrayList<>(intervals.size());
        // 已确认的旧首轮仍按原基准显示。追记实际学习日会调整尚未确认的首轮。
        LocalDate baseline = byRound.containsKey(1) && row.baseBusinessDate() != null
            ? row.baseBusinessDate() : row.reviewBaseDate();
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
