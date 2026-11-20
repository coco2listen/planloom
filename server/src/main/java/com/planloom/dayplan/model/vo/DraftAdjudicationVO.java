package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.AdjudicationOutcome;
import com.planloom.dayplan.model.enums.DraftItemField;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record DraftAdjudicationVO(
    @NotNull @Valid DraftItemField field,
    @NotNull @Valid AdjudicationOutcome outcome) {
}
