package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.SetupKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 目录中可接续的初始化记录。
 *
 * @author silas
 * @since 2026-11-20
 */
public record InterruptedSetupVO(
    @NotNull @Valid SetupKind kind,
    @NotNull @Valid OffsetDateTime lastAttemptAt,
    @NotNull String name,
    @NotNull List<@Valid SetupStepVO> steps) {
}
