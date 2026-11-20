package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.dayplan.model.enums.DraftRevisionKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

/**
 * 草稿一次修订的来源、容量与计划项快照。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftRevisionVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) String aiSummary,
    @Valid CapacitySnapshotVO capacity,
    @NotNull @Valid LastChange change,
    @NotNull List<@Valid DraftRevisionItemVO> items,
    @NotNull @Valid DraftRevisionKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String revisionId,
    @NotNull @Min(1) Integer revisionNo,
    @NotNull List<@Valid UnscheduledTaskVO> unscheduledTasks) {
}
