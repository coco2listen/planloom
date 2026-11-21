package com.planloom.audit.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * 对象的历史页、全量条数与后续游标。
 *
 * @author silas
 * @since 2026-11-21
 */
public record HistoryPageVO(List<HistoryEntryVO> items, long total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
