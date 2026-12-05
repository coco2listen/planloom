package com.planloom.task.service;

import com.planloom.repetition.model.vo.ReviewSequenceVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public interface TaskCompletionParticipant {
    public List<Integer> currentIntervals();

    public long open(long taskId, LocalDate date, Instant now, List<Integer> intervals);

    public boolean hasWholeLearningCompletion(long taskId);

    public void voidSequence(long sequenceId, Instant now);

    public List<ReviewSequenceVO> sequences(long taskId, LocalDate today, boolean web);
}
