package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.enums.DraftStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 草稿的基本信息、当前状态与最终审核结果。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftRecordVO(
    @NotNull @Valid LocalDate businessDate,
    @NotNull @Valid OffsetDateTime createdAt,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String draftId,
    @NotNull @Min(0L) Long draftVersion,
    @NotNull Boolean expired,
    @JsonInclude(JsonInclude.Include.ALWAYS) String rejectedReason,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid OffsetDateTime resolvedAt,
    @NotNull @Valid DraftStatus status) {
}
