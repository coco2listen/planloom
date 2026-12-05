package com.planloom.repetition.service;

import com.planloom.repetition.mapper.ReviewSequenceMapper.ReviewSequenceFacts;
import com.planloom.repetition.model.vo.DueReviewRoundListVO;
import com.planloom.repetition.model.vo.ReviewPlacementVO;
import com.planloom.repetition.model.vo.ReviewRoundVO;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;

public interface ReviewRoundQueryService {
    public DueReviewRoundListVO dueRounds(LocalDate date);

    public ReviewPlacementVO placement(ReviewRoundKey key, int estimatedRemainingMinutes, int availableMinutes);

    public ReviewSequenceFacts reference(long sequenceId);

    public Map<ReviewRoundKey, RoundDetails> rounds(Set<ReviewRoundKey> keys, LocalDate date);

    public void validateActivityRound(long taskId, ReviewRoundKey key);

    record ReviewRoundKey(long sequenceId, int round) {
    }

    record RoundDetails(ReviewRoundVO view, boolean activeCurrent) {
    }
}
