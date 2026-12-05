package com.planloom.execution.model.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

@Builder
@Jacksonized
public record UpdateDispositionDTO(
    @Min(0L) Long baseVersion,
    JsonNullable<@Valid DispositionDTO> disposition) {
    @AssertTrue(message = "必须提交处置意愿字段")
    @JsonIgnore
    public boolean isDispositionPresent() {
        return disposition != null && disposition.isPresent();
    }
}
