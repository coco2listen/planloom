package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.enums.AiRevisionKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

public record AiRevisionSummaryVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) String clientLabel,
    @NotNull @Valid AiRevisionKind kind,
    @NotNull @Valid OffsetDateTime revisionAt,
    @NotNull Boolean webEditedAfter) {
}
