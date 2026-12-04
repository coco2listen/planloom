package com.planloom.task.model.vo;

import java.util.List;

/**
 * 当前任务或指定内部阶段的备注列表。
 *
 * @author silas
 * @since 2026-12-03
 */
public record TaskNotesVO(List<TaskNoteVO> items, int total) {
}
