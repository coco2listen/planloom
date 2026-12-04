package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 条目处理历史分页和筛选范围内的次数。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ItemProcessingHistoryVO(List<ItemProcessingRecordVO> items, long total,
    @JsonInclude(ALWAYS) String nextCursor) {
}
