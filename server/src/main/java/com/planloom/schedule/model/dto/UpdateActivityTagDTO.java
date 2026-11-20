package com.planloom.schedule.model.dto;

import com.planloom.schedule.model.enums.ColorKey;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 基于编辑版本局部修改活动标签的参数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateActivityTagDTO(
    @NotNull @Min(0L) Long baseVersion,
    @Valid ColorKey colorKey,
    Boolean includeInPlan,
    @Size(min = 1, max = 200) String name) {
}
