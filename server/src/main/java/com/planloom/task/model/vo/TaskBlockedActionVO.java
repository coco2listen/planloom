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
 * 被业务条件阻止的任务操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskBlockedActionVO(
    TaskAction action, Reason reason) {

    /**
     * 阻止操作的业务条件。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Reason {
        /** 存在应保留的业务历史。 */
        HAS_BUSINESS_HISTORY,
        /** 存在待确认变更。 */
        HAS_PENDING_CHANGE
    }

}
