package com.planloom.repetition.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 提交复习达标的序列版本及承载记录。
 *
 * @author silas
 * @since 2026-11-21
 */
@Builder
@Jacksonized
public record ConfirmReviewPassDTO(
    @NotNull @Min(0) Long baseVersion,
    @NotNull @Valid ReviewPassCarrierDTO carrier,
    @JsonInclude(JsonInclude.Include.NON_NULL) @Valid CarrierExecutionDTO execution,
    @JsonInclude(JsonInclude.Include.NON_NULL) @JsonSetter(nulls = Nulls.FAIL) List<
        @NotNull @Valid ReviewCoverageDTO> additionalCoverage) {

    /**
     * 本次实际投入同时覆盖的同一任务的其他复习轮次。
     *
     * @author silas
     * @since 2026-12-03
     */
    @Builder
    @Jacksonized
    public record ReviewCoverageDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String reviewSequenceId,
        @NotNull @Min(1) Integer round,
        @NotNull @Min(0) Long baseVersion) {
    }

    /**
     * 同时记录本次执行完成时绑定的承载记录版本和计时。
     *
     * @author silas
     * @since 2026-12-02
     */
    @Builder
    @Jacksonized
    public record CarrierExecutionDTO(
        @NotNull @Min(0) Long baseVersion,
        @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
    }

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
