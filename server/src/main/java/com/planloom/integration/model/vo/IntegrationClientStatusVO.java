package com.planloom.integration.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.integration.model.enums.IntegrationClient;
import com.planloom.integration.model.enums.IntegrationCompatibility;
import com.planloom.integration.model.enums.ProgramState;
import com.planloom.setup.model.enums.LocalPath;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 客户端程序路径、兼容性与两类安装状态。
 *
 * @author silas
 * @since 2026-11-21
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record IntegrationClientStatusVO(
    @NotNull IntegrationClient client, @NotNull ProgramState program,
    @JsonSetter(nulls = Nulls.SET) LocalPath programPath,
    @NotNull IntegrationCompatibility compatibility, @NotNull @Valid McpIntegrationStatusVO mcp,
    @NotNull @Valid SkillIntegrationStatusVO skills) {
}
