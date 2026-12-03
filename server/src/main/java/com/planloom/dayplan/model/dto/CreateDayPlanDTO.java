package com.planloom.dayplan.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 创建下一业务日正式首版的完整安排。
 *
 * @author silas
 * @since 2026-12-03
 */
public record CreateDayPlanDTO(@NotNull List<@NotNull @Valid CreateDayPlanItemDTO> items) {
}
