package com.planloom.task.model.vo;

import java.util.List;

/**
 * 筛选去重后的任务列表。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskListVO(
    List<TaskListItemVO> items, long total) {

}
