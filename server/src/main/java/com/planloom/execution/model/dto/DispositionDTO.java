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

@Builder
@Jacksonized
public record DispositionDTO(
    @NotNull @Valid DispositionKind kind,
    JsonNullable<@Valid LocalDate> notBeforeDate) {
    public DispositionDTO {
        notBeforeDate = notBeforeDate == null ? JsonNullable.undefined() : notBeforeDate;
    }

    @AssertTrue(message = "不早于日期仅适用于延期")
    @JsonIgnore
    public boolean isNotBeforeDateApplicable() {
        return notBeforeDate.orElse(null) == null || kind == DispositionKind.DEFER;
    }
}
