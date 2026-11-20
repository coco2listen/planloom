package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.HealthServiceName;
import com.planloom.settings.model.enums.HealthStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 本地服务健康状态与初始化标记。
 *
 * @author silas
 * @since 2026-11-20
 */
public record HealthVO(
    @NotNull Boolean initialized,
    @NotNull Long pid,
    @NotNull HealthServiceName service,
    @NotNull @Valid HealthStatus status) {
}
