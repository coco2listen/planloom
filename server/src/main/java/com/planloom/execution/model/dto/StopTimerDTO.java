package com.planloom.execution.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 停止计时的请求，可指定修正后的结束时刻。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record StopTimerDTO(
    @NotNull @Min(0L) Long baseVersion,
    @Valid LocalDateTimeDTO endedAt,
    @JsonInclude(JsonInclude.Include.NON_NULL) Boolean pause) {
}
