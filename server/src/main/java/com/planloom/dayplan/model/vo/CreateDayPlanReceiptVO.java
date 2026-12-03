package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 正式首版的固定回执，操作标识由 HTTP 响应头返回。
 *
 * @author silas
 * @since 2026-12-03
 */
public record CreateDayPlanReceiptVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planId,
    @NotNull @Min(1) Integer versionNo,
    @JsonIgnore long operationId) {
}
