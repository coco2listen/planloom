package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.enums.GoalNature;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 目标属性、状态与当前渠道可用的操作。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalHeaderVO(
    String goalId, long version, String name, Status status, Instant archivedAt, Instant statusChangedAt,
    String description, String currentLevel, String expectedOutcome, String completionCriteria,
    LocalDate deadlineDate, String resourceLimits, Priority priority, GoalNature nature, boolean recentFocus,
    String progressNote,
    @JsonInclude(JsonInclude.Include.NON_NULL) DueHintVO deadlineHint,
    List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    /**
     * 当前对象可用的操作。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Action {
        /** 编辑。 */
        UPDATE,

        /** 暂停。 */
        PAUSE,

        /** 恢复。 */
        RESUME,

        /** 取消。 */
        CANCEL,

        /** 完成。 */
        COMPLETE,

        /** 撤销完成。 */
        UNDO_COMPLETION,

        /** 归档。 */
        ARCHIVE,

        /** 取消归档。 */
        UNARCHIVE,

        /** 删除。 */
        DELETE
    }

    /**
     * 操作受限的原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum BlockReason {
        /** 存在待确认变更。 */
        HAS_PENDING_CHANGE,

        /** 存在业务历史。 */
        HAS_BUSINESS_HISTORY
    }

    /**
     * 受限操作及其原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record BlockedActionVO(Action action, BlockReason reason) {
    }
}
