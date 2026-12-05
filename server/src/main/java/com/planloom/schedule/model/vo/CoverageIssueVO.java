package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.schedule.model.enums.CoverageIssueKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

@JsonPropertyOrder({"businessDate", "end", "kind", "start"})
public record CoverageIssueVO(
    @NotNull @Valid CoverageIssueKind kind,
    @NotNull String start,
    @NotNull String end,
    @Valid LocalDate businessDate) {
}
