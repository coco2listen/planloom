package com.planloom.setup.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 建立规划空间所需的初始设置。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record StartSetupDTO(
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):00$") String boundaryTime,
    @NotNull @Size(min = 1, max = 1024) String location,
    @NotNull @Size(min = 1, max = 60) String name,
    @NotNull @Size(min = 1) String zoneId) {
}
