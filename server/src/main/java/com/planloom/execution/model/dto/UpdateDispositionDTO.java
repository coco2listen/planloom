package com.planloom.execution.model.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * MCP 处置意愿写入请求，显式 null 清除处置意愿。
 *
 * @author silas
 * @since 2026-11-21
 */
@Builder
@Jacksonized
public record UpdateDispositionDTO(
    @NotNull @Min(0L) Long baseVersion,
    JsonNullable<@Valid DispositionDTO> disposition) {
    /**
     * @return 请求是否提供处置意愿字段，包含显式 null
     */
    @AssertTrue(message = "必须提交处置意愿字段")
    @JsonIgnore
    public boolean isDispositionPresent() {
        return disposition != null && disposition.isPresent();
    }
}
