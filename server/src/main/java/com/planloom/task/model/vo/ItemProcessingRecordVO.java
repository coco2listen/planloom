package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record ItemProcessingRecordVO(String recordId, String taskId, String taskName, LocalDate businessDate,
    @JsonInclude(ALWAYS) String result, Instant recordedAt) {
}
