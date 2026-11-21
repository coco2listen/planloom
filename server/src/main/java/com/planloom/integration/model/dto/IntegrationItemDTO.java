package com.planloom.integration.model.dto;

import com.planloom.integration.model.enums.IntegrationClient;
import com.planloom.integration.model.enums.IntegrationKind;
import jakarta.validation.constraints.NotNull;

/**
 * 枚举限定的单项安装请求。
 *
 * @author silas
 * @since 2026-11-21
 */
public record IntegrationItemDTO(@NotNull IntegrationClient client, @NotNull IntegrationKind kind) {
}
