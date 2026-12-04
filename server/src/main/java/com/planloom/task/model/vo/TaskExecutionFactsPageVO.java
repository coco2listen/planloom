package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * 候选任务执行事实的有界查询结果。
 *
 * @author silas
 * @since 2026-12-03
 */
public record TaskExecutionFactsPageVO(List<TaskExecutionFactVO> items, int total,
    @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
}
