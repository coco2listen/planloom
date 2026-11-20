package com.planloom.setup.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 检查位置或接续初始化时提交的本地路径。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record SetupLocationDTO(
    @NotNull @Size(min = 1, max = 1024) String location) {
}
