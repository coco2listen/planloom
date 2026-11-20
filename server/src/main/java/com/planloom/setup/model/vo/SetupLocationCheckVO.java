package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.enums.SetupLocationInaccessibleReason;
import com.planloom.setup.model.enums.SetupLocationStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 规划空间位置的检查结果。
 *
 * @author silas
 * @since 2026-11-20
 */
public record SetupLocationCheckVO(
    @NotNull @Valid CloudSyncVO cloudSync,
    @Valid ExistingPlanningSpaceVO existingSpace,
    @Valid SetupLocationInaccessibleReason inaccessibleReason,
    @Valid InterruptedSetupVO interruptedSetup,
    @NotNull @Valid LocalPath location,
    @NotNull @Valid SetupLocationStatus status,
    @Valid LocalPath suggestedSubdirectory) {
}
