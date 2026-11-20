package com.planloom.audit.model.enums;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

/**
 * 供响应展示的最近变更来源，包括发生时刻、操作渠道与可选客户端标签。
 *
 * @author silas
 * @since 2026-11-20
 */
public record LastChange(
    @NotNull @Valid OffsetDateTime changedAt,
    @NotNull @Valid OperationChannel channel,
    @JsonInclude(JsonInclude.Include.ALWAYS) String clientLabel) {
}
