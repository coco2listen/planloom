package com.planloom.integration.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * 一次 Web 安装请求中的客户端和安装项。
 *
 * @author silas
 * @since 2026-11-21
 */
public record InstallIntegrationsDTO(@NotNull @Size(min = 1, max = 4096) String directory,
    @NotNull @Size(min = 1, max = 4) List<@NotNull @Valid IntegrationItemDTO> items) {
}
