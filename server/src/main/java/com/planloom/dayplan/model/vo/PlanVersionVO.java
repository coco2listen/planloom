package com.planloom.dayplan.model.vo;

import com.planloom.audit.model.enums.LastChange;
import com.planloom.dayplan.model.enums.PlanVersionOrigin;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

/**
 * 正式计划指定版本的内容、变化及操作来源。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanVersionVO(
    @NotNull @Valid LastChange change,
    @NotNull List<@Valid PlanVersionChangeVO> changes,
    @Valid PlanVersionDraftOriginVO draftOrigin,
    @NotNull Boolean isCurrent,
    @NotNull Boolean isFinal,
    @NotNull @Min(0) Integer itemCount,
    @NotNull List<@Valid PlanVersionItemVO> items,
    @NotNull @Valid PlanVersionOrigin origin,
    @NotNull @Min(1) Integer versionNo,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String operationId) {
}
