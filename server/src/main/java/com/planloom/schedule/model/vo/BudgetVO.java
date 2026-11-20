package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 有效作息的可分配预算及固定占用时长。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BudgetVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer allocatableMinutes,
    @NotNull List<@Valid TagMinutesVO> byTag,
    @NotNull @Min(0) Integer fixedOccupiedMinutes) {
}
