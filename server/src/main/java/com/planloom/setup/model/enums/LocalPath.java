package com.planloom.setup.model.enums;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 含原始路径与展示路径的本地路径。
 *
 * @author silas
 * @since 2026-11-20
 */
public record LocalPath(
    @NotNull @Size(min = 1) String displayPath,
    @NotNull @Size(min = 1) String path) {
}
