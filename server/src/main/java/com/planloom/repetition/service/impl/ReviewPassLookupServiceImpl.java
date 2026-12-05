package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.service.ReviewPassLookupService;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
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

    @Override
    public boolean hasPlanItemPass(long id) {
        return passes.exists(Wrappers.<ReviewPass>query().eq("plan_item_id", id));
    }

    @Override
    public boolean hasActivityPass(long id) {
        return passes.exists(Wrappers.<ReviewPass>query().eq("unplanned_activity_id", id));
    }

    @Override
    public Map<Long, CarrierPass> planItems(Set<Long> ids) {
        return carriers(ids, true);
    }

    @Override
    public Map<Long, CarrierPass> activities(Set<Long> ids) {
        return carriers(ids, false);
    }

    @Override
    public Optional<RoundPass> roundPass(ReviewRoundKey key) {
        ReviewPass pass = passes.activeRound(key.sequenceId(), key.round());
        return Optional.ofNullable(pass).map(current -> new RoundPass(current.effectiveCompletionDate(),
            current.getConfirmedAt(), current.getPlanItemId(), current.getUnplannedActivityId()));
    }

    @Override
    public CarrierConfirmations confirmations(Set<Long> planItemIds, Set<Long> activityIds) {
        if (planItemIds.isEmpty() && activityIds.isEmpty()) {
            return new CarrierConfirmations(Map.of(), Map.of());
        }
        List<ReviewPass> carried = passes.carrierConfirmations(planItemIds.toString(), activityIds.toString());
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

    private Map<Long, CarrierPass> carriers(Set<Long> ids, boolean planItem) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        List<ReviewPassMapper.CarrierState> carried = passes.carrierStates(
            planItem ? ids.toString() : "[]", planItem ? "[]" : ids.toString());
        Map<Long, CarrierPass> states = HashMap.newHashMap(carried.size());
        for (ReviewPassMapper.CarrierState pass : carried) {
            CarrierPass state = ReviewSequenceStatus.VOIDED.name().equals(pass.sequenceStatus())
                ? CarrierPass.SEQUENCE_VOIDED : pass.latest() ? CarrierPass.CAN_UNDO : CarrierPass.LATER_PASSED;
            Long owner = planItem ? pass.planItemId() : pass.unplannedActivityId();
            states.merge(owner, state, (first, next) -> first.compareTo(next) >= 0 ? first : next);
        }
        return states;
    }
}
