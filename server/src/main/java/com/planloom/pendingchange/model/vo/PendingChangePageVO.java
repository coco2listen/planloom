package com.planloom.pendingchange.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * 按提议时间倒序分页的待确认变更。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PendingChangePageVO(List<PendingChangeVO> items, long total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
