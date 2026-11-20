package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.DraftAction;
import com.planloom.dayplan.model.enums.DraftBlockReason;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record DraftBlockedActionVO(
    @NotNull @Valid DraftAction action,
    @NotNull @Valid DraftBlockReason reason) {
}
