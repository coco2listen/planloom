package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.converter.ReviewSequenceConverter;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.model.vo.DueReviewRoundListVO;
import com.planloom.repetition.model.vo.DueReviewRoundVO;
import com.planloom.repetition.model.vo.ReviewRefVO;
import com.planloom.repetition.model.vo.ReviewRoundStateVO;
import com.planloom.repetition.service.ReviewRoundQueryService;
import com.planloom.task.service.TaskQueryService;
import com.planloom.task.service.TaskQueryService.ReviewTaskFacts;
import com.planloom.task.model.vo.TaskDetailVO.SchedulabilityVO;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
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

    @Override
    public DueReviewRoundListVO dueRounds(LocalDate date) {
        List<ReviewSequence> candidates = sequences.selectList(Wrappers.<ReviewSequence>query()
            .eq("status", ReviewSequenceStatus.ACTIVE.name()).lt("base_business_date", date).orderByAsc("id"));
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
        List<DueReviewRoundVO> items = due.stream().map(row -> {
            ReviewTaskFacts task = taskFacts.get(row.sequence().taskId());
            ReviewRoundStateVO state = row.state();
            return new DueReviewRoundVO(Long.toString(row.sequence().id()), task.task(), state.round(), state.dueDate(),
                state.overdueDays(), state.intervalDays(), task.schedulability(), task.lockedScope(),
                task.completionCriteria());
        }).sorted(Comparator.comparing(DueReviewRoundVO::dueDate)).toList();
        return new DueReviewRoundListVO(items, items.size());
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
        Map<Long, List<ReviewPass>> bySequence = activePasses(candidates);
        Map<Long, ReviewTaskFacts> allFacts = tasks.reviewFacts(
            candidates.stream().map(ReviewSequence::taskId).collect(Collectors.toSet()));
        Map<ReviewRoundKey, PlanningRoundFacts> result = HashMap.newHashMap(keys.size());
        for (ReviewSequence row : candidates) {
            List<ReviewPass> facts = bySequence.getOrDefault(row.id(), List.of());
            List<ReviewRoundStateVO> rounds = ReviewSequenceConverter.rounds(row, date, facts);
            ReviewTaskFacts task = allFacts.get(row.taskId());
            SchedulabilityVO schedulability = task.schedulability();
            boolean active = row.status() == ReviewSequenceStatus.ACTIVE;
            for (ReviewRoundStateVO round : rounds) {
                ReviewRoundKey key = new ReviewRoundKey(row.id(), round.round());
                if (keys.contains(key)) {
                    LocalDate due = round.dueDate();
                    ReviewRefVO ref = due == null ? null : new ReviewRefVO(Long.toString(row.id()), round.round(), due);
                    boolean currentAndDue =
                        active && due != null && !due.isAfter(date) && round.passBusinessDate() == null;
                    result.put(key,
                        new PlanningRoundFacts(ref, row.taskId(), currentAndDue, schedulability, round, task));
                }
            }
        }
        return result;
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
