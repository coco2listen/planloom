package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.enums.CapacityStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 某次 AI 修订的作息配置状态与排程容量记录。
 *
 * @author silas
 * @since 2026-11-20
 */
public record CapacitySnapshotVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer allocatableMinutes,
    @JsonInclude(JsonInclude.Include.ALWAYS) Integer remainingMinutes,
    @NotNull @Min(0) Integer scheduledMinutes,
    @NotNull @Valid CapacityStatus status) {
}
