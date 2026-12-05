package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

public record TaskExecutionFactsPageVO(List<TaskExecutionFactVO> items, int total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
