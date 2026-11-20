package com.planloom.settings.model.enums;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * 健康检查响应中的服务标识。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum HealthServiceName {
    /** Planloom 本地服务。 */
    @JsonProperty("planloom")
    PLANLOOM
}
