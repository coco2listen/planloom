package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.task.model.vo.TaskDetailVO.TaskExecutionDayVO;
import java.util.List;

/**
 * 按完整业务日期分页的任务执行事实。
 *
 * @author silas
 * @since 2026-11-21
 */
public record TaskExecutionHistoryPageVO(List<TaskExecutionDayVO> items, int total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
