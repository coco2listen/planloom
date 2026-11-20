package com.planloom.common.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 要求提交编辑基准版本的操作参数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record VersionedActionDTO(
    @NotNull @Min(0L) Long baseVersion) {
}
