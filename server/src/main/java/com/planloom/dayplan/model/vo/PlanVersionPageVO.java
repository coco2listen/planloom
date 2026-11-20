package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 正式计划版本历史分页及当前版本号。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanVersionPageVO(
    @NotNull List<@Valid PlanVersionVO> items,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor,
    @NotNull @Min(0) Integer total) {
}
