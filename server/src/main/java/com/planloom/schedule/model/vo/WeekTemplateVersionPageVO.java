package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 周模板配置历史及续页游标。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"items", "nextCursor", "total"})
public record WeekTemplateVersionPageVO(
    @NotNull List<@Valid WeekTemplateVersionSummaryVO> items,
    @NotNull @Min(0) Integer total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
