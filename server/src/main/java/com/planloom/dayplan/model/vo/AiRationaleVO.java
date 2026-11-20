package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 草稿计划项的 AI 安排理由及其来源。
 *
 * @author silas
 * @since 2026-11-20
 */
public record AiRationaleVO(
    @Valid CapacitySnapshotVO capacity,
    @NotNull @Valid AiRevisionSummaryVO sourceRevision,
    @JsonInclude(JsonInclude.Include.ALWAYS) String summary,
    @NotNull List<@Valid UnscheduledTaskVO> unscheduledTasks) {
}
