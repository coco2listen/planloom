package com.planloom.task.model.vo;

import com.planloom.task.model.enums.TaskAction;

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
