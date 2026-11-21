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
 * 筛选去重后的任务列表。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskListVO(
    List<TaskListItemVO> items, long total) {

}
