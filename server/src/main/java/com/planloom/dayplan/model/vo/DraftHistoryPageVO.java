package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 按草稿分页的修订历史以及后续页游标和总数。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftHistoryPageVO(
    @NotNull List<@Valid DraftHistoryVO> items,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor,
    @NotNull @Min(0) Integer total) {
}
