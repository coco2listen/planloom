package com.planloom.repetition.service;

import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

public interface ReviewPassLookupService {
    public boolean hasPlanItemPass(long id);

    public boolean hasActivityPass(long id);

    public Map<Long, CarrierPass> planItems(Set<Long> ids);

    public Map<Long, CarrierPass> activities(Set<Long> ids);

    public CarrierConfirmations confirmations(Set<Long> planItemIds, Set<Long> activityIds);

    public Optional<RoundPass> roundPass(ReviewRoundKey key);

    record RoundPass(LocalDate completionDate, long confirmedAt, Long planItemId, Long activityId) {
    }

    record CarrierConfirmations(Map<Long, Long> planItems, Map<Long, Long> activities) {
    }

    enum CarrierPass {
        CAN_UNDO,
        LATER_PASSED,
        SEQUENCE_VOIDED
    }
}
