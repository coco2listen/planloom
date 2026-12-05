package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.enums.GoalNature;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalHeaderVO(
    String goalId, long version, String name, Status status, Instant archivedAt,
    String description, String currentLevel, String expectedOutcome, String completionCriteria,
    LocalDate deadlineDate, String resourceLimits, Priority priority, GoalNature nature, boolean recentFocus,
    String progressNote,
    @JsonInclude(JsonInclude.Include.NON_NULL) DueHintVO deadlineHint,
    List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    public enum Action {
        UPDATE,

        PAUSE,

        RESUME,

        CANCEL,

        COMPLETE,

        UNDO_COMPLETION,

        ARCHIVE,

        UNARCHIVE,

        DELETE
    }

    public enum BlockReason {

        HAS_BUSINESS_HISTORY
    }

    public record BlockedActionVO(Action action, BlockReason reason) {
    }
}
