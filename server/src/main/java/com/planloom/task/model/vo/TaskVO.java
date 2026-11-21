package com.planloom.task.model.vo;

import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.vo.DueHintVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.task.model.enums.NotSchedulableReason;
import com.planloom.task.model.enums.TaskAction;
import com.planloom.task.model.enums.TaskField;
import com.planloom.task.model.enums.TaskStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 任务属性、版本与操作状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskVO(
    String taskId, long version, String name, @JsonInclude(ALWAYS) ActivityTagRefVO activityTag,
    @JsonInclude(ALWAYS) String description, Priority priority, @JsonInclude(ALWAYS) LocalDate dueDate,
    @JsonInclude(ALWAYS) Integer estimatedMinutes, @JsonInclude(ALWAYS) String completionCriteria,
    @JsonInclude(ALWAYS) String executionScope, @JsonInclude(ALWAYS) String materials,
    @JsonInclude(ALWAYS) String steps,
    boolean needsReview, TaskStatus status, @JsonInclude(ALWAYS) Instant archivedAt,
    @JsonInclude(ALWAYS) Instant completedAt, @JsonInclude(ALWAYS) LocalDate completedBusinessDate,
    @JsonInclude(ALWAYS) Instant statusChangedAt, @JsonInclude(ALWAYS) PreviewRefVO parent,
    @JsonInclude(ALWAYS) PreviewRefVO root, DueHintVO dueHint, List<TaskField> lockedFields,
    List<TaskAction> allowedActions, List<TaskBlockedActionVO> blockedActions) {

}
