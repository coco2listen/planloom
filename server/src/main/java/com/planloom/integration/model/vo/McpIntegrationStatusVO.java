package com.planloom.integration.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.integration.model.enums.IntegrationCheckFailureReason;
import com.planloom.integration.model.enums.IntegrationState;
import jakarta.validation.constraints.NotNull;

/**
 * MCP 项目级注册状态及冲突或检查失败信息。
 *
 * @author silas
 * @since 2026-11-21
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record McpIntegrationStatusVO(@NotNull IntegrationState state,
    @JsonSetter(nulls = Nulls.SET) IntegrationConflictVO conflict,
    @JsonSetter(nulls = Nulls.SET) IntegrationCheckFailureReason checkFailure) {
}
