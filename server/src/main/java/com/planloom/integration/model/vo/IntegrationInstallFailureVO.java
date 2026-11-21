package com.planloom.integration.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.integration.model.enums.IntegrationFailureCode;
import jakarta.validation.constraints.NotNull;

/**
 * 安装失败的原因与可安全展示的说明。
 *
 * @author silas
 * @since 2026-11-21
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record IntegrationInstallFailureVO(@NotNull IntegrationFailureCode code,
    @JsonSetter(nulls = Nulls.SET) String detail) {
}
