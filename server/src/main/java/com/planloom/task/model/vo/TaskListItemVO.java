package com.planloom.task.model.vo;

import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.vo.DueHintVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.task.model.enums.NotSchedulableReason;
import com.planloom.task.model.enums.TaskStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 任务列表中的一行。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskListItemVO(
    String taskId, String name, @JsonInclude(ALWAYS) PreviewRefVO parent, TaskStatus status, boolean archived,
    boolean started, List<TaskListAttributionVO> attributions, @JsonInclude(ALWAYS) ActivityTagRefVO activityTag,
    Priority priority, @JsonInclude(ALWAYS) LocalDate dueDate, DueHintVO dueHint,
    @JsonInclude(ALWAYS) Long ownActualSeconds, @JsonInclude(ALWAYS) Integer estimatedMinutes,
    List<NotSchedulableReason> notSchedulableReasons, boolean hasPendingChange,
    @JsonInclude(ALWAYS) Instant lastExecutedAt, Instant updatedAt,
    @JsonInclude(NON_NULL) List<@NotNull @Valid TaskUnmetPredecessorVO> unmetPredecessors,
    @JsonInclude(NON_NULL) Long liveActualSeconds, @JsonInclude(NON_NULL) Boolean timerPaused,
    @JsonInclude(NON_NULL) TaskPlanningScopeVO scope) {

}
