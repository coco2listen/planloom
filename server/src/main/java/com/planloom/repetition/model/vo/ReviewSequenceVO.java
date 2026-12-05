package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record ReviewSequenceVO(
    String reviewSequenceId, ReviewSequenceStatus status, LocalDate baseBusinessDate,
    LearningCompletionVO learningCompletion, List<ReviewRoundStateVO> rounds, @JsonInclude(ALWAYS) Instant voidedAt,
    List<String> allowedActions) {
}
