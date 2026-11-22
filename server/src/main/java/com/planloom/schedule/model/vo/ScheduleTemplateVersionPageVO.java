package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 按生效时刻倒序排列的作息配置历史分页。
 *
 * @author silas
 * @since 2026-11-21
 */
public record ScheduleTemplateVersionPageVO(
    @NotNull List<@Valid ScheduleTemplateVersionVO> items,
    @NotNull Integer total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
