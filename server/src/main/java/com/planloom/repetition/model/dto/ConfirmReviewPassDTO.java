package com.planloom.repetition.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 提交复习达标的序列版本及承载记录。
 *
 * @author silas
 * @since 2026-11-21
 */
public record ConfirmReviewPassDTO(@NotNull @Min(0) Long baseVersion, @NotNull @Valid ReviewPassCarrierDTO carrier) {
    /**
     * 复习计划项或带明确复习关联的计划外活动，二者只能提交其一。
     *
     * @author silas
     * @since 2026-11-21
     */
    @Builder
    @Jacksonized
    public record ReviewPassCarrierDTO(
        @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
        @Pattern(regexp = "^[0-9]{1,19}$") String unplannedActivityId) {
    }
}
