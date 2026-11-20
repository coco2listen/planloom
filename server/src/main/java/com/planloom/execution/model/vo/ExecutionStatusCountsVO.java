package com.planloom.execution.model.vo;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 日计划聚合中各执行状态的计划项计数。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ExecutionStatusCountsVO(
    @NotNull @Min(0) Integer completed,
    @NotNull @Min(0) Integer inProgress,
    @NotNull @Min(0) Integer incomplete,
    @NotNull @Min(0) Integer lifeItemCount,
    @NotNull @Min(0) Integer notStarted,
    @NotNull @Min(0) Integer total) {
}
