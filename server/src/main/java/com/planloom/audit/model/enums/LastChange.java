package com.planloom.audit.model.enums;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

public record LastChange(
    @NotNull @Valid OffsetDateTime changedAt,
    @NotNull @Valid OperationChannel channel,
    @JsonInclude(JsonInclude.Include.ALWAYS) String clientLabel) {
}
