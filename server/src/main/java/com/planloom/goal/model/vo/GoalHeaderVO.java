package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** 目标属性、状态与当前渠道可用的操作。 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalHeaderVO(
    String goalId, long version, String name, Status status, Instant archivedAt, Instant statusChangedAt,
    String description, String currentLevel, String expectedOutcome, String completionCriteria,
    LocalDate deadlineDate, String resourceLimits, Priority priority,
    @JsonInclude(JsonInclude.Include.NON_NULL) DueHintVO deadlineHint,
    List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    public enum Action {
        UPDATE, PAUSE, RESUME, CANCEL, COMPLETE, UNDO_COMPLETION, ARCHIVE, UNARCHIVE, DELETE
    }

    public enum BlockReason {
        HAS_PENDING_CHANGE, HAS_BUSINESS_HISTORY
    }

    public record BlockedActionVO(Action action, BlockReason reason) {
    }
}
