package com.planloom.dayplan.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

@Builder
@Jacksonized
public record RejectDraftDTO(
    @NotNull @Min(0L) Long baseDraftVersion,
    JsonNullable<@Size(max = 2000) String> reason) {
    public RejectDraftDTO {
        reason = reason == null ? JsonNullable.undefined() : reason;
    }
}
