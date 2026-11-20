package com.planloom.execution.model.vo;

import jakarta.validation.constraints.NotNull;

/**
 * 执行备注文本及其作废时刻。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ExecutionNoteVO(
    @NotNull String text,
    @NotNull Boolean voided) {
}
