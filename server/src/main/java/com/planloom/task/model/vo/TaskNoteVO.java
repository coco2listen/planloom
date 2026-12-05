package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.task.model.enums.TaskNoteKind;
import java.time.OffsetDateTime;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record TaskNoteVO(String taskId, String stageName, TaskNoteKind kind, String content, OffsetDateTime updatedAt) {
}
