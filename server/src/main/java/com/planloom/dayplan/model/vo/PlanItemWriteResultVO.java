package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 由已提交的幂等记录确认的计划项身份。
 *
 * @param planItemId 原操作涉及的计划项标识
 * @author silas
 * @since 2026-11-26
 */
public record PlanItemWriteResultVO(@NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId) {
}
