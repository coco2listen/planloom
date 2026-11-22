package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.HealthServiceName;
import com.planloom.settings.model.enums.HealthStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 本地服务进程及数据库的健康状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record HealthVO(
    @NotNull Long pid,
    @NotNull HealthServiceName service,
    @NotNull @Valid HealthStatus status) {
}
