package com.planloom.setup.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 接入规划空间时确认的数据结构版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record SchemaUpgradeConfirmationDTO(
    @NotNull @Size(min = 1) String fromSchemaVersion,
    @NotNull @Size(min = 1) String toSchemaVersion) {
}
