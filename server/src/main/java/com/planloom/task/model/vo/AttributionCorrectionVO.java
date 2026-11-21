package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import java.time.Instant;
import java.time.LocalDate;

/**
 * 已经确认的任务历史归属更正。
 *
 * @author silas
 * @since 2026-11-20
 */
public record AttributionCorrectionVO(String correctionId, String taskId, LocalDate dateFrom, LocalDate dateTo,
    PreviewRefVO fromGoal, @JsonInclude(JsonInclude.Include.ALWAYS) PreviewRefVO toGoal, Instant confirmedAt) {
}
