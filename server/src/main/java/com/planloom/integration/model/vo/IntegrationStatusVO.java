package com.planloom.integration.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.setup.model.enums.LocalPath;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/**
 * 双客户端真实配置的检查结果。
 *
 * @author silas
 * @since 2026-11-21
 */
public record IntegrationStatusVO(
    @NotNull @Size(min = 2, max = 2) List<@NotNull @Valid IntegrationClientStatusVO> clients,
    @NotNull Instant checkedAt,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalPath directory,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalPath recordedDirectory,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) @Pattern(
        regexp = "[0-9]+\\.[0-9]+\\.[0-9]+([.-][a-zA-Z0-9.-]+)?") String releaseVersion) {
}
