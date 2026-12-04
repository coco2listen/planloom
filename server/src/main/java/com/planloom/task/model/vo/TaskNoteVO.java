package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.task.model.enums.TaskNoteKind;
import java.time.OffsetDateTime;

/**
 * 正式任务或具名内部阶段的一种备注。
 *
 * @author silas
 * @since 2026-12-03
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record TaskNoteVO(String taskId, String stageName, TaskNoteKind kind, String content, OffsetDateTime updatedAt) {
}
