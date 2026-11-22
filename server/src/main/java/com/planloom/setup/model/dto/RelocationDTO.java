package com.planloom.setup.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.setup.model.enums.RelocationMode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 安排重启后搬迁或新建规划空间。
 *
 * @author silas
 * @since 2026-11-21
 */
public record RelocationDTO(
    @NotNull RelocationMode mode,
    @NotBlank @Size(max = 4096) String directory,
    @NotNull Boolean deleteOldDirectory,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4096) String confirmation) {
}
