package com.planloom.setup.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 接入已存在规划空间的参数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UseExistingPlanningSpaceDTO(
    @Valid SchemaUpgradeConfirmationDTO confirmedUpgrade,
    @NotNull @Size(min = 1, max = 1024) String location) {
}
