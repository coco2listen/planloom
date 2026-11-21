package com.planloom.repetition.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 指定复习序列的编辑基准和本次提交的轮次间隔。
 *
 * @author silas
 * @since 2026-11-21
 */
@Builder
@Jacksonized
public record UpdateReviewIntervalsDTO(
    @NotNull @Min(0) Long baseVersion, @NotEmpty List<@NotNull @Valid ReviewIntervalDTO> intervals) {
}
