package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.HealthServiceName;
import com.planloom.settings.model.enums.HealthStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record HealthVO(
    @NotNull Long pid,
    @NotNull HealthServiceName service,
    @NotNull @Valid HealthStatus status) {
}
