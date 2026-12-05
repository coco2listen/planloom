package com.planloom.repetition.service;

import com.planloom.repetition.model.dto.ConfirmReviewPassDTO;
import com.planloom.repetition.model.dto.ConfirmReviewPassDTO.ReviewPassCarrierDTO;
import com.planloom.repetition.model.vo.ReviewPassDateVO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;

public interface ReviewPassService {
    public ReviewSequenceVO confirm(long sequenceId, int round, ConfirmReviewPassDTO request);

    public ReviewPassDateVO previewDate(long sequenceId, int round, String stopRunningSegmentId,
        ReviewPassCarrierDTO request);

    public ReviewSequenceVO undo(long sequenceId, int round);
}
