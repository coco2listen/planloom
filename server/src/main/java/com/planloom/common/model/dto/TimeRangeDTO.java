package com.planloom.common.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 请求中提交的起止时间范围。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record TimeRangeDTO(
    @NotNull @Valid LocalDateTimeDTO end,
    @NotNull @Valid LocalDateTimeDTO start) {
}
