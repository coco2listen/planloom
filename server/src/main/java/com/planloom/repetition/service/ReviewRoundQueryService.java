package com.planloom.repetition.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.repetition.mapper.ReviewInvestmentMapper;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper.ReviewSequenceFacts;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.RepetitionResponseVO.DueReviewRoundListVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.DueReviewRoundVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewInvestmentVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewPlacementVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewPlacementVO.Kind;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewPlacementVO.ReviewPlacementChoiceVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewRoundStateVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewRoundVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewRoundVO.RoundPlanItemVO;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.ReviewTaskFacts;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.SchedulabilityVO;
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

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReviewRoundQueryService {
    private final ReviewSequenceMapper sequences;
    private final ReviewPassMapper passes;
    private final TaskQueryService tasks;
    private final DayPlanItemLookupService planItems;
    private final ReviewInvestmentMapper investments;
    private final BusinessDayService days;

    public DueReviewRoundListVO dueRounds(LocalDate date) {
        List<ReviewSequence> candidates = sequences.selectList(Wrappers.<ReviewSequence>query()
            .eq("status", ReviewSequenceStatus.ACTIVE.name())
            .isNotNull("task_id").le("base_business_date", date.toString()).orderByAsc("id"));
        if (candidates.isEmpty()) {
            return new DueReviewRoundListVO(List.of(), 0);
        }
        Map<Long, List<ReviewPass>> bySequence = passes.sequencePasses(
            candidates.stream().map(ReviewSequence::id).toList().toString()).stream()
            .collect(Collectors.groupingBy(ReviewPass::getSequenceId));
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
            .filter(row -> taskFacts.containsKey(row.sequence().taskId()))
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

    public ReviewPlacementVO placement(ReviewRoundKey key, int estimatedRemainingMinutes, int availableMinutes) {
        LocalDate nextDate = days.today().plusDays(1);
        ReviewSequence sequence = sequences.selectById(key.sequenceId());
        if (sequence == null || sequence.taskId() == null || sequence.status() != ReviewSequenceStatus.ACTIVE
            || !currentRound(sequence, nextDate, key.round())) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.REVIEW_ROUND_NOT_CURRENT,
                "请选择尚未达标的当前复习轮次");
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

    private boolean currentRound(ReviewSequence sequence, LocalDate date, int round) {
        List<ReviewPass> facts = passes.sequencePasses(List.of(sequence.id()).toString());
        return ReviewSequenceConverter.rounds(sequence, date, facts).stream()
            .filter(state -> state.passBusinessDate() == null)
            .findFirst().filter(state -> state.round() == round).isPresent();
    }

    public ReviewSequenceFacts reference(long sequenceId) {
        return sequences.references(Set.of(sequenceId).toString()).stream().findFirst().orElse(null);
    }

    public Map<ReviewRoundKey, RoundDetails> rounds(Set<ReviewRoundKey> keys, LocalDate date) {
        if (keys.isEmpty()) {
            return Map.of();
        }
        Set<Long> ids = keys.stream().map(ReviewRoundKey::sequenceId).collect(Collectors.toSet());
        Map<Long, List<ReviewPass>> facts = passes.sequencePasses(ids.toString()).stream()
            .collect(Collectors.groupingBy(ReviewPass::getSequenceId));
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

    public void validateActivityRound(long taskId, ReviewRoundKey key) {
        ReviewSequence sequence = sequences.selectById(key.sequenceId());
        if (sequence == null || !Objects.equals(sequence.taskId(), taskId)
            || sequence.status() == ReviewSequenceStatus.VOIDED
            || key.round() < 1 || key.round() > sequence.intervals().size()) {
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
            "请选择原任务中的有效复习轮次");
    }

    private record DueRound(ReviewSequence sequence, ReviewRoundStateVO state) {
    }

    public record ReviewRoundKey(long sequenceId, int round) {
    }

    public record RoundDetails(ReviewRoundVO view, boolean activeCurrent) {
    }
}
