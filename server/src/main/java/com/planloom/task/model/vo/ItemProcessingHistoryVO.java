package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record ItemProcessingHistoryVO(List<ItemProcessingRecordVO> items, long total,
    @JsonInclude(ALWAYS) String nextCursor) {
}
