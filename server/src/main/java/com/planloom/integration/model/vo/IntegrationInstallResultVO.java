package com.planloom.integration.model.vo;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 逐项安装结果与安装后重新检查的配置状态。
 *
 * @author silas
 * @since 2026-11-21
 */
public record IntegrationInstallResultVO(@NotNull List<IntegrationInstallItemVO> items,
    @JsonSetter(nulls = Nulls.SET) @NotNull IntegrationStatusVO status) {
}
