package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDate;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record TaskCompletionResultVO(
    TaskVO task, String taskId, LocalDate completedBusinessDate,
    boolean reviewSequenceStarted, @JsonInclude(ALWAYS) String reviewSequenceId) {
}
