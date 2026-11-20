package com.planloom.execution.model.dto;

import com.planloom.execution.model.enums.DispositionKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 记录处置意愿及其说明的请求数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record DispositionDTO(
    @NotNull @Valid DispositionKind kind,
    JsonNullable<@Valid LocalDate> notBeforeDate) {
    public DispositionDTO {
        notBeforeDate = notBeforeDate == null ? JsonNullable.undefined() : notBeforeDate;
    }
}
