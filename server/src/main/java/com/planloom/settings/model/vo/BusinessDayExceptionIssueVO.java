package com.planloom.settings.model.vo;

import com.planloom.settings.model.enums.BusinessDayExceptionIssueKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record BusinessDayExceptionIssueVO(
    String end,
    @NotNull @Valid BusinessDayExceptionIssueKind kind,
    String start) {
}
