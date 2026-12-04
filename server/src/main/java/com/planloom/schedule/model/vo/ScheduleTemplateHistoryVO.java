package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import java.util.List;

/**
 * 作息模板版本历史中的一页，包含符合过滤条件的总数。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ScheduleTemplateHistoryVO(
    @NotNull List<@Valid ScheduleTemplateHistoryItemVO> items,
    @PositiveOrZero long total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
