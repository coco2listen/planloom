package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 一次条目处理事实和录入时的来源任务名称。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ItemProcessingRecordVO(String recordId, String taskId, String taskName, LocalDate businessDate,
    @JsonInclude(ALWAYS) String result, Instant recordedAt) {
}
