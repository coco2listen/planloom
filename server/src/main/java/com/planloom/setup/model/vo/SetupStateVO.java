package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.enums.SetupKind;
import com.planloom.setup.model.enums.SetupStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 当前初始化状态、步骤进度与默认值。
 *
 * @author silas
 * @since 2026-11-20
 */
public record SetupStateVO(
    @NotNull @Valid SetupDefaultsVO defaults,
    @Valid SetupFailureVO failure,
    @Valid SetupKind kind,
    @Valid OffsetDateTime lastAttemptAt,
    @Valid LocalPath location,
    String name,
    @Valid OffsetDateTime startedAt,
    @NotNull @Valid SetupStatus status,
    @NotNull List<@Valid SetupStepVO> steps) {
}
