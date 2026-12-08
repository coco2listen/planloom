package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.enums.GoalNature;
import com.planloom.task.model.vo.TaskResponseVO.TaskUnmetPredecessorVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

public interface GoalResponseVO {
    public record DueHintVO(Kind kind, long days) {
        public enum Kind {
            OVERDUE,
            DUE_TODAY,
            DAYS_LEFT
        }
    }

    public record GoalCreatedVO(GoalDetailVO goal, List<IdMappingVO> idMappings) {
    }

    public record GoalDetailVO(GoalHeaderVO goal, List<PhaseVO> phases,
        GoalProgressVO progress) {
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record GoalHeaderVO(
        String goalId, String name, Goal.Status status, Instant archivedAt,
        String description, String currentLevel, String expectedOutcome, String completionCriteria,
        LocalDate deadlineDate, String resourceLimits, Priority priority, GoalNature nature, boolean recentFocus,
        String progressNote,
        @JsonInclude(JsonInclude.Include.NON_NULL) DueHintVO deadlineHint,
        List<Action> allowedActions, List<BlockedActionVO> blockedActions,
        List<String> predecessorGoalIds, List<String> successorGoalIds, List<PreviewRefVO> predecessorGoals,
        List<PreviewRefVO> successorGoals, List<PreviewRefVO> unmetPredecessorGoals,
        boolean dependencyLocked, List<GoalTaskDependencyVO> dependencyBlockers) {
        public enum Action {
            UPDATE,
            PAUSE,
            RESUME,
            CANCEL,
            ARCHIVE,
            UNARCHIVE,
            DELETE
        }

        public enum BlockReason {
            HAS_TASKS
        }

        public record BlockedActionVO(Action action, BlockReason reason) {
        }
    }

    public record GoalImpactVO(long todoTaskCount) {
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record GoalListItemVO(String goalId, String name, String description, Goal.Status status, boolean archived,
        Priority priority, GoalNature nature, boolean recentFocus, LocalDate deadlineDate,
        @JsonInclude(JsonInclude.Include.NON_NULL) DueHintVO deadlineHint, GoalProgressVO.ProgressRatioVO phases,
        GoalProgressVO.ProgressRatioVO tasks, Long totalInvestmentSeconds, Long monthInvestmentSeconds,
        Instant createdAt,
        Instant updatedAt, List<String> predecessorGoalIds, List<String> successorGoalIds,
        List<PreviewRefVO> unmetPredecessorGoals, boolean dependencyLocked,
        @JsonInclude(JsonInclude.Include.NON_NULL) List<@NotNull @Valid GoalTaskDependencyVO> dependencyBlockers) {
    }

    public record GoalListVO(List<GoalListItemVO> items, int total) {
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record GoalProgressVO(StatusCountsVO phaseCounts, ProgressRatioVO tasks,
        Long totalInvestmentSeconds, Long monthInvestmentSeconds, YearMonth month) {
        public record StatusCountsVO(long notStarted, long inProgress, long completed, long cancelled) {
        }

        public record ProgressRatioVO(long done, long total) {
        }
    }

    public record GoalTaskDependencyVO(@NotNull @Valid PreviewRefVO task,
        @NotNull List<@NotNull @Valid TaskUnmetPredecessorVO> unmetPredecessors,
        @NotNull List<@NotNull @Valid PreviewRefVO> unmetPredecessorPhases,
        @NotNull List<@NotNull @Valid PreviewRefVO> unmetPredecessorGoals) {
    }

    public record GoalUpdateResultVO(GoalHeaderVO goal, GoalImpactVO impact) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record GoalWriteOutcomeVO(Outcome outcome, GoalHeaderVO goal) {
        public enum Outcome {
            APPLIED
        }
    }

    public record IdMappingVO(String clientRef, Type type, String id) {
        public enum Type {
            PHASE,
            TASK
        }
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record PhaseVO(String phaseId, String name, String description, Phase.Status status,
        LocalDate expectedDate, int displayOrder, List<String> predecessorPhaseIds,
        List<String> successorPhaseIds, List<PreviewRefVO> unmetPredecessorPhases,
        List<PreviewRefVO> unmetPredecessorGoals, GoalProgressVO.ProgressRatioVO tasks,
        List<Action> allowedActions,
        List<BlockedActionVO> blockedActions) {
        public enum Action {
            UPDATE_INFO,
            DELETE
        }

        public enum BlockReason {
            GOAL_CANCELLED,
            HAS_TASKS
        }

        public record BlockedActionVO(Action action, BlockReason reason) {
        }
    }
}
