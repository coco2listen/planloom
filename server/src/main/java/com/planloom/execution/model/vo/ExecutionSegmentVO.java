package com.planloom.execution.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.enums.SegmentState;
import com.planloom.execution.model.enums.SegmentVoidSource;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 执行时段的归属、起止时刻、版本和作废状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ExecutionSegmentVO(
    @NotNull @Valid LocalDate businessDate,
    @JsonInclude(JsonInclude.Include.NON_NULL) LocalDate ownerBusinessDate,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid OffsetDateTime endedAt,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String ownerId,
    @NotNull String ownerName,
    @NotNull @Valid SegmentOwnerType ownerType,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String segmentId,
    @NotNull @Valid OffsetDateTime startedAt,
    @NotNull @Valid SegmentState state,
    @NotNull @Min(0L) Long version,
    @JsonInclude(JsonInclude.Include.ALWAYS) SegmentVoidSource voidSource,
    @NotNull Boolean voided) {
}
