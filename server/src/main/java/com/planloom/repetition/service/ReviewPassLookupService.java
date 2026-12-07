package com.planloom.repetition.service;

import java.time.LocalDate;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReviewPassLookupService {
    private final ReviewPassMapper passes;

    public boolean hasPlanItemPass(long id) {
        return passes.exists(Wrappers.<ReviewPass>query().eq("plan_item_id", id));
    }

    public boolean hasActivityPass(long id) {
        return passes.exists(Wrappers.<ReviewPass>query().eq("unplanned_activity_id", id));
    }

    public Map<Long, CarrierPass> planItems(Set<Long> ids) {
        return carriers(ids, true);
    }

    public Map<Long, CarrierPass> activities(Set<Long> ids) {
        return carriers(ids, false);
    }

    public Optional<RoundPass> roundPass(ReviewRoundKey key) {
        ReviewPass pass = passes.activeRound(key.sequenceId(), key.round());
        return Optional.ofNullable(pass).map(current -> new RoundPass(current.effectiveCompletionDate(),
            current.getConfirmedAt(), current.getPlanItemId(), current.getUnplannedActivityId()));
    }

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

    public record RoundPass(LocalDate completionDate, long confirmedAt, Long planItemId, Long activityId) {
    }

    public record CarrierConfirmations(Map<Long, Long> planItems, Map<Long, Long> activities) {
    }

    public enum CarrierPass {
        CAN_UNDO,
        LATER_PASSED,
        SEQUENCE_VOIDED
    }
}
