package com.planloom.dayplan.model.vo;

import com.planloom.audit.model.enums.LastChange;
import com.planloom.dayplan.model.enums.PlanVersionOrigin;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record PlanVersionVO(
    @NotNull @Valid LastChange change,
    @NotNull List<@Valid PlanVersionChangeVO> changes,
    @Valid PlanVersionDraftOriginVO draftOrigin,
    @NotNull Boolean isCurrent,
    @NotNull Boolean isFinal,
    @NotNull @Min(0) Integer itemCount,
    @NotNull List<@Valid PlanVersionItemVO> items,
    @NotNull @Valid PlanVersionOrigin origin,
    @NotNull @Min(1) Integer versionNo) {
}
