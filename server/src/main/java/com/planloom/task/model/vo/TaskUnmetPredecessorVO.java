package com.planloom.task.model.vo;

import com.planloom.common.exception.RefTargetType;
import com.planloom.task.model.enums.TaskStatus;

/**
 * 任务列表中尚未完成的直接前置任务。
 *
 * @author silas
 * @since 2026-11-25
 */
public record TaskUnmetPredecessorVO(RefTargetType type, String id, String name, boolean deleted, TaskStatus status) {
}
