package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.mapper.ReviewSequenceMapper;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.entity.ReviewSequence;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 按承载项批量查询有效达标及对应序列的撤销条件。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReviewPassLookupServiceImpl implements ReviewPassLookupService {
    private final ReviewPassMapper passes;
    private final ReviewSequenceMapper sequences;

    @Override
    public Map<Long, CarrierPass> planItems(Set<Long> ids) {
        return carriers(ids, "plan_item_id", ReviewPass::getPlanItemId);
    }

    @Override
    public Map<Long, CarrierPass> activities(Set<Long> ids) {
        return carriers(ids, "unplanned_activity_id", ReviewPass::getUnplannedActivityId);
    }

    @Override
    public Optional<RoundPass> roundPass(ReviewRoundKey key) {
        ReviewPass pass = passes.selectOne(Wrappers.<ReviewPass>query().eq("review_sequence_id", key.sequenceId())
            .eq("round_no", key.round()).isNull("revoked_at"));
        return Optional.ofNullable(pass).map(current -> new RoundPass(current.effectiveCompletionDate(),
            current.getConfirmedAt(), current.getPlanItemId(), current.getUnplannedActivityId()));
    }

    @Override
    public CarrierConfirmations confirmations(Set<Long> planItemIds, Set<Long> activityIds) {
        if (planItemIds.isEmpty() && activityIds.isEmpty()) {
            return new CarrierConfirmations(Map.of(), Map.of());
        }
        List<ReviewPass> carried = passes.selectList(Wrappers.<ReviewPass>query().isNull("revoked_at")
            .and(owners -> owners.apply("plan_item_id IN (SELECT value FROM json_each({0}))", planItemIds.toString())
                .or().apply("unplanned_activity_id IN (SELECT value FROM json_each({0}))", activityIds.toString())));
        Map<Long, Long> planItems = HashMap.newHashMap(Math.min(carried.size(), planItemIds.size()));
        Map<Long, Long> activities = HashMap.newHashMap(Math.min(carried.size(), activityIds.size()));
        for (ReviewPass pass : carried) {
            if (pass.getPlanItemId() != null) {
                planItems.merge(pass.getPlanItemId(), pass.getConfirmedAt(), Math::max);
            } else {
                activities.merge(pass.getUnplannedActivityId(), pass.getConfirmedAt(), Math::max);
            }
        }
        return new CarrierConfirmations(planItems, activities);
    }

    private Map<Long, CarrierPass> carriers(Set<Long> ids, String column, Function<ReviewPass, Long> owner) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        List<ReviewPass> carried = passes.selectList(Wrappers.<ReviewPass>query().isNull("revoked_at")
            .apply(column + " IN (SELECT value FROM json_each({0}))", ids.toString()));
        if (carried.isEmpty()) {
            return Map.of();
        }
        Set<Long> sequenceIds = carried.stream().map(ReviewPass::getReviewSequenceId).collect(Collectors.toSet());
        Map<Long, Integer> latest = passes.selectList(Wrappers.<ReviewPass>query().isNull("revoked_at")
            .apply("review_sequence_id IN (SELECT value FROM json_each({0}))", sequenceIds.toString())).stream()
            .collect(Collectors.toMap(ReviewPass::getReviewSequenceId, ReviewPass::getRoundNo, Math::max));
        Set<Long> voided = sequences.selectList(Wrappers.<ReviewSequence>query()
            .eq("status", ReviewSequenceStatus.VOIDED.name())
            .apply("id IN (SELECT value FROM json_each({0}))", sequenceIds.toString())).stream()
            .map(ReviewSequence::id).collect(Collectors.toSet());
        Map<Long, CarrierPass> states = HashMap.newHashMap(carried.size());
        for (ReviewPass pass : carried) {
            Long sequenceId = pass.getReviewSequenceId();
            CarrierPass state = voided.contains(sequenceId) ? CarrierPass.SEQUENCE_VOIDED
                : pass.getRoundNo().equals(latest.get(sequenceId)) ? CarrierPass.CAN_UNDO : CarrierPass.LATER_PASSED;
            states.merge(owner.apply(pass), state, (first, next) -> first.compareTo(next) >= 0 ? first : next);
        }
        return states;
    }
}
