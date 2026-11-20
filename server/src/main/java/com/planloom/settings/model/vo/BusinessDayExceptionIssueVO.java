package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.BusinessDayExceptionIssueKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 作息例外重新解析时发现的问题及受影响的时段。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BusinessDayExceptionIssueVO(
    String end,
    @NotNull @Valid BusinessDayExceptionIssueKind kind,
    String start) {
}
