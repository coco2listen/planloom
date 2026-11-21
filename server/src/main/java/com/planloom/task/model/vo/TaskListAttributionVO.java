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
 * 任务列表中显示的目标归属路径。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskListAttributionVO(
    PreviewRefVO goal, @JsonInclude(ALWAYS) PreviewRefVO phase, @JsonInclude(ALWAYS) PreviewRefVO milestone) {

}
