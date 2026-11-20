package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.SetupDefaultBoundaryTime;
import com.planloom.setup.model.enums.LocalPath;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 初始化表单的默认位置、时区和日界。
 *
 * @author silas
 * @since 2026-11-20
 */
public record SetupDefaultsVO(
    @NotNull SetupDefaultBoundaryTime boundaryTime,
    @NotNull String localZoneId,
    @NotNull @Valid LocalPath location) {
}
