package com.planloom.goal.converter;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.GoalMapper.PhaseTaskCount;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.vo.GoalResponseVO.DueHintVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalDetailVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalHeaderVO.Action;
import com.planloom.goal.model.vo.GoalResponseVO.GoalHeaderVO.BlockReason;
import com.planloom.goal.model.vo.GoalResponseVO.GoalHeaderVO.BlockedActionVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalListItemVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalProgressVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalProgressVO.ProgressRatioVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalProgressVO.StatusCountsVO;
import com.planloom.goal.model.vo.GoalResponseVO.GoalTaskDependencyVO;
import com.planloom.goal.model.vo.GoalResponseVO.PhaseVO;
import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.task.service.TaskExecutionReadService.Investment;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class GoalReadConverter {
    private final GoalMapper goals;

    public GoalListItemVO item(Goal goal, GoalRow row, PhaseProgress progress, Investment investment,
        LocalDate today, List<GoalTaskDependencyVO> dependencyBlockers, boolean includeDependencyBlockers) {
        return new GoalListItemVO(Long.toString(goal.id()), goal.name(), goal.description(), row.status(),
            goal.archivedAt() != null, goal.priority(), goal.nature(), goal.recentFocus(),
            goal.deadlineDate(), deadlineHint(goal, row.status(), today),
            new ProgressRatioVO(progress.completedPhases(), progress.totalPhases()),
            new ProgressRatioVO(progress.completedTasks(), progress.totalTasks()), totalSeconds(investment),
            intervalSeconds(investment),
            instant(goal.createdAt()), instant(goal.updatedAt()), row.predecessorGoalIds(), row.successorGoalIds(),
            row.unmetPredecessorGoals(), !row.unmetPredecessorGoals().isEmpty() || !dependencyBlockers.isEmpty(),
            includeDependencyBlockers ? dependencyBlockers : null);
    }

    public record PhaseProgress(long completedPhases, long totalPhases, long completedTasks, long totalTasks) {
        public static PhaseProgress from(List<PhaseVO> phases) {
            return new PhaseProgress(
                phases.stream().filter(phase -> phase.status() == Phase.Status.COMPLETED).count(),
                phases.stream().filter(phase -> phase.status() != Phase.Status.CANCELLED).count(),
                phases.stream().mapToLong(phase -> phase.tasks().done()).sum(),
                phases.stream().mapToLong(phase -> phase.tasks().total()).sum());
        }
    }

    public GoalDetailVO detail(Goal goal, GoalRow row, LocalDate today, List<PhaseVO> phases, Investment investment,
        List<GoalTaskDependencyVO> dependencyBlockers, boolean allTodoLocked) {
        PhaseProgress counts = PhaseProgress.from(phases);
        Map<Phase.Status, Long> phaseCounts =
            phases.stream().collect(Collectors.groupingBy(PhaseVO::status, Collectors.counting()));
        GoalProgressVO progress = new GoalProgressVO(new StatusCountsVO(
            count(phaseCounts, Phase.Status.NOT_STARTED), count(phaseCounts, Phase.Status.IN_PROGRESS),
            counts.completedPhases(), count(phaseCounts, Phase.Status.CANCELLED)),
            new ProgressRatioVO(counts.completedTasks(), counts.totalTasks()), totalSeconds(investment),
            intervalSeconds(investment), YearMonth.from(today));
        return new GoalDetailVO(header(goal, row, today, dependencyBlockers, allTodoLocked), phases, progress);
    }

    public List<PhaseVO> phases(Goal goal, List<Phase> phases, List<PhasePrecedence> edges,
        Map<Long, PhaseTaskCount> counts, Map<Long, List<PreviewRefVO>> unmetPredecessorPhases,
        List<PreviewRefVO> unmetPredecessorGoals) {
        Map<Long, List<String>> predecessor =
            edges.stream().collect(Collectors.groupingBy(PhasePrecedence::successorPhaseId,
                Collectors.mapping(edge -> Long.toString(edge.predecessorPhaseId()), Collectors.toList())));
        Map<Long, List<String>> successor =
            edges.stream().collect(Collectors.groupingBy(PhasePrecedence::predecessorPhaseId,
                Collectors.mapping(edge -> Long.toString(edge.successorPhaseId()), Collectors.toList())));
        return phases.stream().map(phase -> phase(phase, predecessor.getOrDefault(phase.id(), List.of()),
            successor.getOrDefault(phase.id(), List.of()),
            counts.getOrDefault(phase.id(), new PhaseTaskCount(phase.id(), 0, 0, 0)),
            unmetPredecessorPhases.getOrDefault(phase.id(), List.of()), unmetPredecessorGoals,
            goal.status() == Goal.Status.CANCELLED || goal.archivedAt() != null)).toList();
    }

    private GoalHeaderVO header(Goal goal, GoalRow row, LocalDate today,
        List<GoalTaskDependencyVO> dependencyBlockers, boolean allTodoLocked) {
        Goal.Status status = row.status();
        List<Action> actions = new ArrayList<>();
        actions.add(Action.UPDATE);
        if (goal.archivedAt() != null) {
            actions.add(Action.UNARCHIVE);
        } else {
            actions.addAll(switch (status) {
                case ACTIVE -> List.of(Action.PAUSE, Action.CANCEL);
                case PAUSED -> List.of(Action.RESUME, Action.CANCEL);
                case CANCELLED, COMPLETED -> List.of(Action.ARCHIVE);
            });
        }
        List<BlockReason> restrictions = goals.assignedTaskCount(goal.id()) == 0
            ? List.of() : List.of(BlockReason.HAS_TASKS);
        if (restrictions.isEmpty()) {
            actions.add(Action.DELETE);
        }
        return new GoalHeaderVO(Long.toString(goal.id()), goal.name(), status,
            instant(goal.archivedAt()), goal.description(), goal.currentLevel(), goal.expectedOutcome(),
            goal.completionCriteria(), goal.deadlineDate(), goal.resourceLimits(), goal.priority(), goal.nature(),
            goal.recentFocus(), goal.progressNote(), deadlineHint(goal, status, today), List.copyOf(actions),
            restrictions.stream().map(reason -> new BlockedActionVO(Action.DELETE, reason)).toList(),
            row.predecessorGoalIds(), row.successorGoalIds(), row.predecessorGoals(), row.successorGoals(),
            row.unmetPredecessorGoals(), !row.unmetPredecessorGoals().isEmpty() || allTodoLocked,
            dependencyBlockers);
    }

    private static PhaseVO phase(Phase phase, List<String> predecessors, List<String> successors,
        PhaseTaskCount count, List<PreviewRefVO> unmetPredecessorPhases, List<PreviewRefVO> unmetPredecessorGoals,
        boolean editingBlocked) {
        List<PhaseVO.Action> actions = new ArrayList<>();
        List<PhaseVO.BlockedActionVO> blocked = new ArrayList<>();
        if (editingBlocked) {
            blocked.add(new PhaseVO.BlockedActionVO(PhaseVO.Action.UPDATE_INFO, PhaseVO.BlockReason.GOAL_CANCELLED));
        } else {
            actions.add(PhaseVO.Action.UPDATE_INFO);
        }
        if (count.assigned() > 0) {
            blocked.add(new PhaseVO.BlockedActionVO(PhaseVO.Action.DELETE, PhaseVO.BlockReason.HAS_TASKS));
        } else {
            actions.add(PhaseVO.Action.DELETE);
        }
        return new PhaseVO(Long.toString(phase.id()), phase.name(), phase.description(),
            PhaseTaskCount.status(phase, count), phase.expectedDate(), phase.displayOrder(), predecessors, successors,
            unmetPredecessorPhases, unmetPredecessorGoals, new ProgressRatioVO(count.done(), count.total()),
            List.copyOf(actions),
            List.copyOf(blocked));
    }

    private static Long totalSeconds(Investment investment) {
        return investment == null ? null : investment.totalMillis() / 1000;
    }

    private static Long intervalSeconds(Investment investment) {
        return investment == null || investment.intervalMillis() == 0 ? null : investment.intervalMillis() / 1000;
    }

    private static <T> long count(Map<T, Long> counts, T key) {
        return counts.getOrDefault(key, 0L);
    }

    private static DueHintVO deadlineHint(Goal goal, Goal.Status status, LocalDate today) {
        if (goal.deadlineDate() == null || status == Goal.Status.COMPLETED
            || status == Goal.Status.CANCELLED) {
            return null;
        }
        long days = ChronoUnit.DAYS.between(today, goal.deadlineDate());
        if (days < 0) {
            return new DueHintVO(DueHintVO.Kind.OVERDUE, -days);
        }
        if (days == 0) {
            return new DueHintVO(DueHintVO.Kind.DUE_TODAY, 0);
        }
        return new DueHintVO(DueHintVO.Kind.DAYS_LEFT, days);
    }

    private static Instant instant(Long millis) {
        return millis == null ? null : Instant.ofEpochMilli(millis);
    }

}
