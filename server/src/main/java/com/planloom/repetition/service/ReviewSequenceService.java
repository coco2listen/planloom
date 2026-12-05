package com.planloom.repetition.service;

import com.planloom.repetition.model.dto.AppendReviewRoundDTO;
import com.planloom.repetition.model.dto.RecordTaskLearningCompletionDTO;
import com.planloom.repetition.model.dto.UpdateReviewIntervalsDTO;
import com.planloom.repetition.model.vo.ReviewSequenceVO;

public interface ReviewSequenceService {
    public void preserveDeletedTaskName(long id, String name);

    public LearningRecord recordLearning(long taskId, RecordTaskLearningCompletionDTO request);

    record LearningRecord(ReviewSequenceVO sequence, boolean created) {
    }

    public ReviewSequenceVO pause(long id);

    public ReviewSequenceVO resume(long id);

    public ReviewSequenceVO appendRound(long id, AppendReviewRoundDTO request);

    public ReviewSequenceVO end(long id);

    public ReviewSequenceVO updateIntervals(long id, UpdateReviewIntervalsDTO request);
}
