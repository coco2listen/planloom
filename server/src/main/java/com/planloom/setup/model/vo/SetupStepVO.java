package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.SetupStep;
import com.planloom.setup.model.enums.SetupStepState;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 初始化步骤及其当前状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record SetupStepVO(
    @NotNull @Valid SetupStepState state,
    @NotNull @Valid SetupStep step) {
}
