package com.planloom.execution.model.vo;

import jakarta.validation.constraints.NotNull;

public record ExecutionNoteVO(
    @NotNull String text,
    @NotNull Boolean voided) {
}
