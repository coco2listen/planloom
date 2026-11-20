package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record AiRationaleVO(
    @Valid CapacitySnapshotVO capacity,
    @NotNull @Valid AiRevisionSummaryVO sourceRevision,
    @JsonInclude(JsonInclude.Include.ALWAYS) String summary,
    @NotNull List<@Valid UnscheduledTaskVO> unscheduledTasks) {
}
