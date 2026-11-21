package com.planloom.task.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * MCP 提交的根任务当前归属替换。
 *
 * @author silas
 * @since 2026-11-20
 */
public record UpdateTaskAttributionsDTO(@NotNull @Min(0) Long baseVersion,
    @NotNull List<@NotNull @Valid TaskAttributionDTO> attributions) {
}
