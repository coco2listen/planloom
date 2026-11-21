package com.planloom.integration.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.integration.model.enums.IntegrationClient;
import com.planloom.integration.model.enums.IntegrationInstallOutcome;
import com.planloom.integration.model.enums.IntegrationKind;
import jakarta.validation.constraints.NotNull;

/**
 * 所选客户端与安装项的实际安装结果。
 *
 * @author silas
 * @since 2026-11-21
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record IntegrationInstallItemVO(@NotNull IntegrationClient client, @NotNull IntegrationKind kind,
    @NotNull IntegrationInstallOutcome outcome, @JsonSetter(nulls = Nulls.SET) IntegrationInstallFailureVO failure,
    @JsonSetter(nulls = Nulls.SET) IntegrationConflictVO conflict) {
}
