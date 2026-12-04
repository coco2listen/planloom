package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.repetition.model.enums.ReviewSequenceStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 任务详情中的复习序列及轮次状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ReviewSequenceVO(
    String reviewSequenceId, long version, ReviewSequenceStatus status, LocalDate baseBusinessDate,
    LearningCompletionVO learningCompletion, List<ReviewRoundStateVO> rounds, @JsonInclude(ALWAYS) Instant voidedAt,
    List<String> allowedActions) {
}
