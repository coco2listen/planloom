package com.planloom.settings.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 安排日界或业务时区变更的设置与预览依据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateBusinessDaySettingsDTO(
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):00$") String boundaryTime,
    @NotNull @Pattern(regexp = "^pv1:[0-9a-f]{64}$") String previewBasis,
    @NotNull @Size(min = 1) String zoneId) {
}
