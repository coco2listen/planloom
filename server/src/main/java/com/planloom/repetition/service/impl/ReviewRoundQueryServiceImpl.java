package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper.ReviewSequenceFacts;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.DueReviewRoundListVO;
import com.planloom.repetition.model.vo.DueReviewRoundVO;
import com.planloom.repetition.model.vo.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.ReviewPlacementVO;
import com.planloom.repetition.model.vo.ReviewPlacementVO.Kind;
import com.planloom.repetition.model.vo.ReviewPlacementVO.ReviewPlacementChoiceVO;
import com.planloom.repetition.model.vo.ReviewRefVO;
import com.planloom.repetition.model.vo.ReviewRoundStateVO;
import com.planloom.repetition.model.vo.ReviewRoundVO;
import com.planloom.repetition.model.vo.ReviewRoundVO.RoundPlanItemVO;
import com.planloom.repetition.service.ReviewInvestmentService;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.ReviewTaskFacts;
import com.planloom.task.model.vo.TaskDetailVO.SchedulabilityVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在同一读事务内批量核对当前轮次的到期日期与排程关系。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReviewRoundQueryServiceImpl implements ReviewRoundQueryService {
    private final ReviewSequenceMapper sequences;
    private final ReviewPassMapper passes;
    private final TaskQueryService tasks;
    private final DayPlanItemLookupService planItems;
    private final ReviewInvestmentService investments;
    private final BusinessDayService days;

    @Override
    public DueReviewRoundListVO dueRounds(LocalDate date) {
        List<ReviewSequence> candidates = sequences.selectList(Wrappers.<ReviewSequence>query()
            .eq("status", ReviewSequenceStatus.ACTIVE.name())
            .apply("COALESCE(learning_business_date, base_business_date) <= {0}", date.toString()).orderByAsc("id"));
        if (candidates.isEmpty()) {
            return new DueReviewRoundListVO(List.of(), 0);
        }
        Map<Long, List<ReviewPass>> bySequence = activePasses(candidates);
        List<DueRound> due = new ArrayList<>();
        for (ReviewSequence candidate : candidates) {
            List<ReviewPass> facts = bySequence.getOrDefault(candidate.id(), List.of());
            ReviewSequenceConverter.rounds(candidate, date, facts).stream()
                .filter(round -> round.passBusinessDate() == null).findFirst()
                .filter(round -> round.dueDate() != null && !round.dueDate().isAfter(date))
                .ifPresent(round -> due.add(new DueRound(candidate, round)));
        }
        Set<Long> taskIds = due.stream().map(row -> row.sequence().taskId()).collect(Collectors.toSet());
        Map<Long, ReviewTaskFacts> taskFacts = tasks.reviewFacts(taskIds);
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual = investments.investments(due.stream()
            .map(row -> row.sequence().id()).collect(Collectors.toSet()));
        List<DueReviewRoundVO> items = due.stream()
            .filter(row -> !taskFacts.get(row.sequence().taskId()).task().deleted())
            .map(row -> {
                ReviewTaskFacts task = taskFacts.get(row.sequence().taskId());
                ReviewSequence sequence = row.sequence();
                ReviewRoundStateVO state = row.state();
                return new DueReviewRoundVO(Long.toString(sequence.id()), task.task(), state.round(),
                    state.dueDate(), state.overdueDays(), state.intervalDays(), schedulability(sequence, task),
                    sequence.learningTopic(), scope(sequence, task), completionCriteria(sequence, task),
                    actual.getOrDefault(new ReviewRoundKey(sequence.id(), state.round()), List.of()));
            }).sorted(Comparator.comparing(DueReviewRoundVO::dueDate)).toList();
        return new DueReviewRoundListVO(items, items.size());
    }

    @Override
    public ReviewPlacementVO placement(ReviewRoundKey key, int estimatedRemainingMinutes, int availableMinutes) {
        LocalDate nextDate = days.today().plusDays(1);
        PlanningRoundFacts facts = planningFacts(Set.of(key), nextDate).get(key);
        if (facts == null || !facts.currentAndDue()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_ROUND_NOT_CURRENT,
                "请选择下一业务日到期且尚未达标的当前轮次");
        }
        if (!facts.schedulability().reasons().isEmpty()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.TASK_NOT_SCHEDULABLE,
                "该轮目前不能安排，请核对复习可排程原因");
        }
        int shortfallMinutes = Math.max(0, estimatedRemainingMinutes - availableMinutes);
        List<ReviewPlacementChoiceVO> choices = new ArrayList<>();
        if (shortfallMinutes == 0) {
            choices.add(new ReviewPlacementChoiceVO(Kind.FULL, estimatedRemainingMinutes));
        } else {
            choices.add(new ReviewPlacementChoiceVO(Kind.DEFER, 0));
            if (availableMinutes > 0) {
                choices.add(new ReviewPlacementChoiceVO(Kind.SPLIT, availableMinutes));
            }
        }
        return new ReviewPlacementVO(nextDate, Long.toString(key.sequenceId()), key.round(), estimatedRemainingMinutes,
            availableMinutes, shortfallMinutes, choices);
    }

    @Override
    public Map<ReviewRoundKey, PlanningRoundFacts> planningFacts(Set<ReviewRoundKey> keys, LocalDate date) {
        if (keys.isEmpty()) {
            return Map.of();
        }
        Set<Long> ids = keys.stream().map(ReviewRoundKey::sequenceId).collect(Collectors.toSet());
        List<ReviewSequence> candidates = sequences.selectList(Wrappers.<ReviewSequence>query()
            .apply("id IN (SELECT value FROM json_each({0}))", ids.toString()));
        if (candidates.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<ReviewPass>> bySequence = passHistory(ids);
        Map<Long, ReviewTaskFacts> allFacts = tasks.reviewFacts(
            candidates.stream().map(ReviewSequence::taskId).collect(Collectors.toSet()));
        Map<ReviewRoundKey, PlanningRoundFacts> result = HashMap.newHashMap(keys.size());
        for (ReviewSequence row : candidates) {
            List<ReviewPass> history = bySequence.getOrDefault(row.id(), List.of());
            List<ReviewPass> activePasses = history.stream().filter(pass -> pass.getRevokedAt() == null).toList();
            List<ReviewRoundStateVO> rounds = ReviewSequenceConverter.rounds(row, date, activePasses);
            ReviewTaskFacts task = allFacts.get(row.taskId());
            SchedulabilityVO schedulability = schedulability(row, task);
            boolean active = row.status() == ReviewSequenceStatus.ACTIVE && !task.task().deleted();
            for (ReviewRoundStateVO round : rounds) {
                ReviewRoundKey key = new ReviewRoundKey(row.id(), round.round());
                if (keys.contains(key)) {
                    LocalDate due = round.dueDate();
                    LocalDate display = due == null ? historicalDueDate(round, history) : due;
                    ReviewRefVO ref =
                        display == null ? null
                            : new ReviewRefVO(Long.toString(row.id()), round.round(), display, row.learningTopic());
                    boolean activeCurrent = active && due != null && round.passBusinessDate() == null;
                    boolean currentAndDue = activeCurrent && !due.isAfter(date);
                    result.put(key, new PlanningRoundFacts(ref, row.taskId(), currentAndDue,
                        activeCurrent, schedulability, round, task, row.learningTopic(), scope(row, task),
                        completionCriteria(row, task)));
                }
            }
        }
        return result;
    }

    @Override
    public ReviewSequenceFacts reference(long sequenceId) {
        return sequences.references(Set.of(sequenceId).toString()).stream().findFirst().orElse(null);
    }

    @Override
    public Map<ReviewRoundKey, RoundDetails> rounds(Set<ReviewRoundKey> keys, LocalDate date) {
        if (keys.isEmpty()) {
            return Map.of();
        }
        Set<Long> ids = keys.stream().map(ReviewRoundKey::sequenceId).collect(Collectors.toSet());
        Map<Long, List<ReviewPass>> facts = passes.taskSequencePasses(ids.toString()).stream()
            .collect(Collectors.groupingBy(ReviewPass::getReviewSequenceId));
        Map<ReviewRoundKey, List<RoundPlanItemVO>> sameDay = planItems.reviewRoundItems(date, ids);
        Map<ReviewRoundKey, List<ReviewInvestmentVO>> actual = investments.investments(ids);
        Map<ReviewRoundKey, RoundDetails> result = HashMap.newHashMap(keys.size());
        for (ReviewSequenceFacts sequence : sequences.references(ids.toString())) {
            List<Integer> intervals = sequence.intervalDays();
            Map<Integer, ReviewPass> passed = facts.getOrDefault(sequence.id(), List.of()).stream()
                .collect(Collectors.toMap(ReviewPass::getRoundNo, pass -> pass));
            for (ReviewRoundKey key : keys) {
                if (key.sequenceId() == sequence.id() && key.round() <= intervals.size()) {
                    result.put(key,
                        round(sequence, key, intervals.get(key.round() - 1), passed,
                            sameDay.getOrDefault(key, List.of()),
                            actual.getOrDefault(key, List.of())));
                }
            }
        }
        return result;
    }

    private static RoundDetails round(ReviewSequenceFacts sequence, ReviewRoundKey key, int interval,
        Map<Integer, ReviewPass> passed, List<RoundPlanItemVO> sameDay, List<ReviewInvestmentVO> actual) {
        ReviewPass previous = passed.get(key.round() - 1);
        LocalDate base = key.round() == 1 ? sequence.baseDate()
            : previous == null ? null : previous.effectiveCompletionDate();
        LocalDate due = base == null ? null : base.plusDays(interval);
        ReviewPass pass = passed.get(key.round());
        boolean activeCurrent = sequence.status() == ReviewSequenceStatus.ACTIVE && due != null && pass == null;
        ReviewRoundVO view = new ReviewRoundVO(Long.toString(sequence.id()), key.round(), due,
            sequence.taskName(), sequence.topic(), Objects.toString(
                sequence.content() == null ? sequence.scope() : sequence.content(), ""),
            Objects.toString(sequence.topic() == null ? sequence.completionCriteria() : null, ""),
            pass == null ? null : Instant.ofEpochMilli(pass.getConfirmedAt()),
            sameDay, actual);
        return new RoundDetails(view, activeCurrent);
    }

    @Override
    public void validateActivityRound(long taskId, ReviewRoundKey key, LocalDate date) {
        ReviewSequence sequence = sequences.selectById(key.sequenceId());
        if (sequence == null || sequence.taskId() != taskId || sequence.status() == ReviewSequenceStatus.VOIDED) {
            throw invalidActivityRound();
        }
        List<ReviewPass> active = passes.selectList(Wrappers.<ReviewPass>query()
            .eq("review_sequence_id", key.sequenceId()).isNull("revoked_at"));
        boolean known = ReviewSequenceConverter.rounds(sequence, date, active).stream()
            .anyMatch(state -> state.round() == key.round() && state.dueDate() != null);
        if (!known) {
            throw invalidActivityRound();
        }
    }

    private static SchedulabilityVO schedulability(ReviewSequence sequence, ReviewTaskFacts task) {
        return sequence.learningContent() == null ? task.schedulability() : task.learningSchedulability();
    }

    private static String scope(ReviewSequence sequence, ReviewTaskFacts task) {
        return sequence.learningContent() == null ? task.lockedScope() : sequence.learningContent();
    }

    private static String completionCriteria(ReviewSequence sequence, ReviewTaskFacts task) {
        return sequence.learningTopic() == null ? task.completionCriteria() : null;
    }

    private static BusinessException invalidActivityRound() {
        return BusinessException.legacyUnprocessableContent(ProblemCode.REFERENCE_INVALID,
            "请选择原任务中已有到期日的有效复习轮次");
    }

    private static LocalDate historicalDueDate(ReviewRoundStateVO state, List<ReviewPass> history) {
        // 原到期依据被撤销后，仍显示已经关联时可用的前轮完成事实。
        return history.stream().filter(pass -> pass.getRoundNo() == state.round() - 1)
            .findFirst().map(pass -> pass.effectiveCompletionDate().plusDays(state.intervalDays()))
            .orElse(null);
    }

    private Map<Long, List<ReviewPass>> passHistory(Set<Long> ids) {
        return passes.selectList(Wrappers.<ReviewPass>query()
            .apply("review_sequence_id IN (SELECT value FROM json_each({0}))", ids.toString())
            .orderByDesc("confirmed_at", "id")).stream()
            .collect(Collectors.groupingBy(ReviewPass::getReviewSequenceId));
    }

    private Map<Long, List<ReviewPass>> activePasses(List<ReviewSequence> candidates) {
        List<Long> ids = candidates.stream().map(ReviewSequence::id).toList();
        return passes.selectList(Wrappers.<ReviewPass>query().isNull("revoked_at")
            .apply("review_sequence_id IN (SELECT value FROM json_each({0}))", ids.toString())).stream()
            .collect(Collectors.groupingBy(ReviewPass::getReviewSequenceId));
    }

    /**
     * 已到期且尚未达标的当前轮次。
     *
     * @author silas
     * @since 2026-11-21
     */
    private record DueRound(ReviewSequence sequence, ReviewRoundStateVO state) {
    }
}
