package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.enums.SetupFailureCode;
import com.planloom.setup.model.enums.SetupStep;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 失败的初始化步骤及恢复信息。
 *
 * @author silas
 * @since 2026-11-20
 */
public record SetupFailureVO(
    @NotNull @Valid SetupFailureCode code,
    String detail,
    @Valid LocalPath recoveryFile,
    @NotNull @Valid SetupStep step) {
}
