package com.planloom.common.model.enums;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

/**
 * 带偏移的实际起止时刻。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"endAt", "startAt"})
public record TimeRange(
    @NotNull @Valid OffsetDateTime startAt,
    @NotNull @Valid OffsetDateTime endAt) {
}
