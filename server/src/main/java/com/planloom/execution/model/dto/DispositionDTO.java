package com.planloom.execution.model.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.planloom.execution.model.enums.DispositionKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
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

    /**
     * @return 不早于日期是否仅用于延期
     */
    @AssertTrue(message = "不早于日期仅适用于延期")
    @JsonIgnore
    public boolean isNotBeforeDateApplicable() {
        return notBeforeDate.orElse(null) == null || kind == DispositionKind.DEFER;
    }
}
