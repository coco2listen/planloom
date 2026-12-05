package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.task.model.vo.TaskDetailVO.TaskExecutionDayVO;
import java.util.List;

public record TaskExecutionHistoryPageVO(List<TaskExecutionDayVO> items, int total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
