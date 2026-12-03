package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 正式计划单项变更的原始结果，无实际改动时版本号为空。
 *
 * @author silas
 * @since 2026-12-03
 */
public record PlanItemChangeReceiptVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planId,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(1) Integer versionNo) {
}
