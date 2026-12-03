package com.planloom.dayplan.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 用户确认的整天重排变更列表。
 *
 * @author silas
 * @since 2026-12-03
 */
public record DayPlanReplanDTO(@NotEmpty List<@NotNull @Valid PlanItemChangeDTO> changes) {
}
