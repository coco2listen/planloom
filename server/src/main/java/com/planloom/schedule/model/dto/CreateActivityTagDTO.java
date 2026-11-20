package com.planloom.schedule.model.dto;

import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ColorKey;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 自定义活动标签的创建参数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateActivityTagDTO(
    @NotNull @Valid ActivityTagCategory category,
    @NotNull @Valid ColorKey colorKey,
    Boolean includeInPlan,
    @NotNull @Size(min = 1, max = 200) String name) {
}
