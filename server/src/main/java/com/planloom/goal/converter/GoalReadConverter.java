package com.planloom.goal.converter;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper.ConditionRow;
import com.planloom.goal.mapper.GoalMapper.EvidenceTaskRow;
import com.planloom.goal.mapper.GoalMapper.GoalStatsRow;
import com.planloom.audit.model.vo.HistoryEntryVO;
import com.planloom.goal.mapper.GoalMapper.MilestoneTaskCount;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.vo.DueHintVO;
import com.planloom.goal.model.vo.EvidenceSummaryVO;
import com.planloom.goal.model.vo.GoalDetailVO;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalHeaderVO.Action;
import com.planloom.goal.model.vo.GoalHeaderVO.BlockReason;
import com.planloom.goal.model.vo.GoalHeaderVO.BlockedActionVO;
import com.planloom.goal.model.vo.GoalListItemVO;
import com.planloom.goal.model.vo.GoalProgressVO;
import com.planloom.goal.model.vo.GoalProgressVO.MilestoneCountsVO;
import com.planloom.goal.model.vo.GoalProgressVO.ProgressRatioVO;
import com.planloom.goal.model.vo.GoalProgressVO.StatusCountsVO;
import com.planloom.goal.model.vo.GoalTaskDependencyVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.OutcomeConditionVO;
import com.planloom.goal.model.vo.OutcomeConditionVO.EvidenceInvalidReason;
import com.planloom.goal.model.vo.OutcomeConditionVO.OutcomeEvidenceVO;
import com.planloom.goal.model.vo.PhaseVO;
import com.planloom.goal.service.OutcomeEvidenceReadService;
import com.planloom.goal.service.RouteDeletionEligibility.Restrictions;
import com.planloom.goal.service.GoalDeletionService;
import com.planloom.goal.service.OutcomeEvidenceReadService.Check;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * 将同一读取快照中的持久化数据组装为目标页面数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Component
@RequiredArgsConstructor
public class GoalReadConverter {
    private final GoalDeletionService goalDeletion;

    public GoalListItemVO item(Goal goal, GoalStatsRow stats, LocalDate today,
        List<GoalTaskDependencyVO> dependencyBlockers) {
        return new GoalListItemVO(Long.toString(goal.id()), goal.name(), goal.description(), goal.status(),
            goal.archivedAt() != null, stats.pending(), goal.priority(), goal.nature(), goal.recentFocus(),
            goal.deadlineDate(), deadlineHint(goal, today),
            new ProgressRatioVO(stats.milestonesDone(), stats.milestonesTotal()),
            new ProgressRatioVO(stats.tasksDone(), stats.tasksTotal()), stats.totalInvestment(),
            stats.monthInvestment(),
            instant(goal.createdAt()), instant(goal.updatedAt()), dependencyBlockers);
    }

    /**
     * 组装目标路线视图所需的阶段、里程碑及其关联数据。
     *
     * @author silas
     * @since 2026-12-01
     */
    public record RouteRows(List<Phase> phases, List<PhasePrecedence> edges, List<Milestone> milestones,
        Map<Long, Milestone> referencedMilestones, List<ConditionRow> conditions, List<EvidenceTaskRow> tasks,
        List<MilestoneTaskCount> taskCounts,
        Set<Long> evidenceEdited, Restrictions deletion, boolean phaseOnly) {
    }

    /**
     * 同一批路线数据生成的阶段和里程碑视图。
     *
     * @author silas
     * @since 2026-12-01
     */
    public record RouteViews(List<PhaseVO> phases, List<MilestoneVO> milestones) {
    }

    public GoalDetailVO detail(Goal goal, LocalDate today, boolean mcp, Long statusChangedAt, RouteRows rows,
        GoalStatsRow stats, List<HistoryEntryVO> history, List<PendingChangeVO> pendingChanges) {
        RouteViews route = route(goal, mcp, rows);
        Map<Phase.Status, Long> phaseCounts =
            rows.phases().stream().collect(Collectors.groupingBy(Phase::status, Collectors.counting()));
        Map<Milestone.Status, Long> milestoneCounts =
            rows.milestones().stream().collect(Collectors.groupingBy(Milestone::status, Collectors.counting()));
        GoalProgressVO progress = new GoalProgressVO(new StatusCountsVO(
            count(phaseCounts, Phase.Status.NOT_STARTED), count(phaseCounts, Phase.Status.IN_PROGRESS),
            count(phaseCounts, Phase.Status.COMPLETED), count(phaseCounts, Phase.Status.CANCELLED)),
            new MilestoneCountsVO(count(milestoneCounts, Milestone.Status.NOT_ACHIEVED),
                count(milestoneCounts, Milestone.Status.PAUSED),
                count(milestoneCounts, Milestone.Status.ACHIEVED), count(milestoneCounts, Milestone.Status.CANCELLED)),
            new ProgressRatioVO(stats.tasksDone(), stats.tasksTotal()), stats.totalInvestment(),
            stats.monthInvestment(),
            YearMonth.from(today));
        return new GoalDetailVO(header(goal, today, mcp, statusChangedAt), pendingChanges, route.phases(),
            route.milestones(),
            progress, history);
    }

    public RouteViews route(Goal goal, boolean mcp, RouteRows rows) {
        Map<Long, List<String>> predecessor =
            rows.edges().stream().collect(Collectors.groupingBy(PhasePrecedence::successorPhaseId,
                Collectors.mapping(edge -> Long.toString(edge.predecessorPhaseId()), Collectors.toList())));
        Map<Long, List<String>> successor =
            rows.edges().stream().collect(Collectors.groupingBy(PhasePrecedence::predecessorPhaseId,
                Collectors.mapping(edge -> Long.toString(edge.successorPhaseId()), Collectors.toList())));
        Map<Long,
            List<String>> milestoneIds = rows.milestones().stream().filter(milestone -> milestone.phaseId() != null)
                .collect(Collectors.groupingBy(Milestone::phaseId,
                    Collectors.mapping(milestone -> Long.toString(milestone.id()), Collectors.toList())));
        Map<Long, Milestone> milestonesById = rows.referencedMilestones();
        Map<Long, Long> linkedTasks =
            rows.taskCounts().stream()
                .collect(Collectors.toMap(MilestoneTaskCount::milestoneId, MilestoneTaskCount::count));
        Map<Long, EvidenceTaskRow> tasksById =
            rows.tasks().stream().collect(Collectors.toMap(EvidenceTaskRow::id, Function.identity()));
        boolean cancelled = goal.status() == Goal.Status.CANCELLED;
        List<Check> checks = rows.conditions().stream().map(row -> OutcomeEvidenceReadService.check(row,
            tasksById.get(row.taskId()), milestonesById.get(row.referencedMilestoneId()))).toList();
        Map<Long, List<Check>> phaseConditions = checks.stream().filter(check -> check.condition().phaseId() != null)
            .collect(Collectors.groupingBy(check -> check.condition().phaseId()));
        Map<Long, List<Check>> milestoneConditions = checks.stream()
            .filter(check -> check.condition().milestoneId() != null)
            .collect(Collectors.groupingBy(check -> check.condition().milestoneId()));
        Function<Check, OutcomeConditionVO> conditionView = check -> condition(check,
            milestonesById.get(check.condition().referencedMilestoneId()), tasksById.get(check.condition().taskId()),
            mcp, cancelled);
        List<PhaseVO> phaseViews = rows.phases().stream().map(phase -> {
            List<Check> current = phaseConditions.getOrDefault(phase.id(), List.of());
            return phase(phase, predecessor.getOrDefault(phase.id(), List.of()),
                successor.getOrDefault(phase.id(), List.of()), current.stream().map(conditionView).toList(),
                OutcomeEvidenceReadService.summary(current), milestoneIds.getOrDefault(phase.id(), List.of()),
                cancelled, mcp, rows.deletion().phaseBlocked(phase.id()));
        }).toList();
        List<MilestoneVO> milestoneViews = rows.phaseOnly() ? List.of() : rows.milestones().stream().map(milestone -> {
            List<Check> current = milestoneConditions.getOrDefault(milestone.id(), List.of());
            boolean modified = evidenceModified(milestone, current, rows.evidenceEdited());
            return milestone(milestone, current.stream().map(conditionView).toList(),
                OutcomeEvidenceReadService.summary(current),
                linkedTasks.getOrDefault(milestone.id(), 0L), modified, mcp, cancelled, rows.deletion());
        }).toList();
        return new RouteViews(phaseViews, milestoneViews);
    }

    private static boolean evidenceModified(Milestone milestone, List<Check> checks, Set<Long> evidenceEdited) {
        if (milestone.achievedAt() == null) {
            return false;
        }
        if (evidenceEdited.contains(milestone.id())) {
            return true;
        }
        return checks.stream().map(Check::condition).map(ConditionRow::evidenceChangedAt)
            .filter(Objects::nonNull).anyMatch(changed -> changed > milestone.achievedAt());
    }

    public GoalHeaderVO header(Goal goal, LocalDate today, boolean mcp, Long statusChangedAt) {
        List<Action> actions = new ArrayList<>();
        actions.add(Action.UPDATE);
        if (goal.status() == Goal.Status.ACTIVE) {
            actions.addAll(List.of(Action.PAUSE, Action.CANCEL));
            if (!mcp) {
                actions.add(Action.COMPLETE);
            }
        } else if (goal.status() == Goal.Status.PAUSED) {
            actions.addAll(List.of(Action.RESUME, Action.CANCEL));
            if (!mcp) {
                actions.add(Action.COMPLETE);
            }
        } else if (!mcp) {
            if (goal.status() == Goal.Status.COMPLETED && goal.archivedAt() == null) {
                actions.add(Action.UNDO_COMPLETION);
            }
            actions.add(goal.archivedAt() == null ? Action.ARCHIVE : Action.UNARCHIVE);
        }
        List<BlockReason> restrictions = mcp ? List.of() : goalDeletion.restrictions(goal.id());
        if (!mcp && restrictions.isEmpty()) {
            actions.add(Action.DELETE);
        }
        return new GoalHeaderVO(Long.toString(goal.id()), goal.version(), goal.name(), goal.status(),
            instant(goal.archivedAt()),
            instant(statusChangedAt), goal.description(), goal.currentLevel(), goal.expectedOutcome(),
            goal.completionCriteria(),
            goal.deadlineDate(), goal.resourceLimits(), goal.priority(), goal.nature(), goal.recentFocus(),
            goal.progressNote(), deadlineHint(goal, today),
            List.copyOf(actions),
            restrictions.stream().map(reason -> new BlockedActionVO(Action.DELETE, reason)).toList());
    }

    private static PhaseVO phase(Phase phase, List<String> predecessors, List<String> successors,
        List<OutcomeConditionVO> conditions, EvidenceSummaryVO evidence, List<String> milestoneIds, boolean cancelled,
        boolean mcp, boolean deletionBlocked) {
        List<PhaseVO.Action> actions = new ArrayList<>();
        List<PhaseVO.BlockedActionVO> blocked = new ArrayList<>();
        if (cancelled) {
            blocked.add(new PhaseVO.BlockedActionVO(PhaseVO.Action.UPDATE_INFO, PhaseVO.BlockReason.GOAL_CANCELLED));
        } else {
            actions.add(PhaseVO.Action.UPDATE_INFO);
        }
        if (!mcp) {
            if (cancelled || deletionBlocked) {
                blocked.add(new PhaseVO.BlockedActionVO(PhaseVO.Action.DELETE, cancelled
                    ? PhaseVO.BlockReason.GOAL_CANCELLED : PhaseVO.BlockReason.HAS_BUSINESS_HISTORY));
            } else {
                actions.add(PhaseVO.Action.DELETE);
            }
        }
        return new PhaseVO(Long.toString(phase.id()), phase.version(), phase.name(), phase.description(),
            phase.status(),
            instant(phase.completedAt()), phase.skipConfirmedAt() != null, phase.displayOrder(), predecessors,
            successors,
            conditions, evidence, milestoneIds,
            List.copyOf(actions), List.copyOf(blocked));
    }

    private static MilestoneVO milestone(Milestone milestone, List<OutcomeConditionVO> conditions,
        EvidenceSummaryVO evidence, long linkedTasks, boolean modified, boolean mcp, boolean cancelled,
        Restrictions deletion) {
        boolean achieved = milestone.status() == Milestone.Status.ACHIEVED;
        List<MilestoneVO.Action> actions = new ArrayList<>();
        List<MilestoneVO.BlockedActionVO> blocked = new ArrayList<>();
        if (cancelled) {
            blocked.add(new MilestoneVO.BlockedActionVO(MilestoneVO.Action.UPDATE_INFO,
                MilestoneVO.BlockReason.GOAL_CANCELLED));
        } else if (milestone.status() != Milestone.Status.CANCELLED) {
            actions.add(MilestoneVO.Action.UPDATE_INFO);
            if (milestone.status() == Milestone.Status.NOT_ACHIEVED) {
                actions.addAll(List.of(MilestoneVO.Action.PAUSE, MilestoneVO.Action.CANCEL));
            } else if (milestone.status() == Milestone.Status.PAUSED) {
                actions.addAll(List.of(MilestoneVO.Action.RESUME, MilestoneVO.Action.CANCEL));
            }
            if (!mcp) {
                if (achieved) {
                    actions.add(MilestoneVO.Action.UNDO_ACHIEVEMENT);
                } else if (evidence.valid() == evidence.total()) {
                    actions.add(MilestoneVO.Action.ACHIEVE);
                } else {
                    blocked.add(new MilestoneVO.BlockedActionVO(MilestoneVO.Action.ACHIEVE,
                        MilestoneVO.BlockReason.EVIDENCE_MISSING, evidence.total() - evidence.valid()));
                }
            }
        }
        if (!mcp) {
            boolean pending = deletion.pendingMilestones().contains(milestone.id());
            boolean history = deletion.historyOrReferences().contains(milestone.id());
            if (cancelled || history || pending) {
                MilestoneVO.BlockReason reason = cancelled ? MilestoneVO.BlockReason.GOAL_CANCELLED
                    : pending ? MilestoneVO.BlockReason.HAS_PENDING_CHANGE
                        : MilestoneVO.BlockReason.HAS_BUSINESS_HISTORY;
                blocked.add(new MilestoneVO.BlockedActionVO(MilestoneVO.Action.DELETE, reason));
            } else {
                actions.add(MilestoneVO.Action.DELETE);
            }
        }
        return new MilestoneVO(Long.toString(milestone.id()), milestone.version(), milestone.name(),
            milestone.description(),
            string(milestone.phaseId()), milestone.expectedDate(), milestone.status(), instant(milestone.achievedAt()),
            conditions, evidence, modified, achieved && evidence.valid() < evidence.total(), linkedTasks,
            List.copyOf(actions), List.copyOf(blocked));
    }

    /** @return 成果条件的当前证明和可用操作 */
    public static OutcomeConditionVO condition(Check check, Milestone milestone,
        EvidenceTaskRow evidenceTask, boolean mcp, boolean cancelled) {
        ConditionRow row = check.condition();
        PreviewRefVO reference =
            milestone == null ? null : ref(RefTargetType.MILESTONE, milestone.id(), milestone.name());
        OutcomeEvidenceVO evidence = null;
        if (row.evidenceId() != null) {
            boolean valid = check.valid();
            PreviewRefVO task =
                evidenceTask == null ? null : ref(RefTargetType.TASK, evidenceTask.id(), evidenceTask.name());
            evidence =
                new OutcomeEvidenceVO(string(row.evidenceId()), row.evidenceContent(), row.linkUrl(), row.localPath(),
                    task, valid, valid ? null : EvidenceInvalidReason.TASK_NOT_COMPLETED, instant(row.recordedAt()));
        }
        List<OutcomeConditionVO.Action> actions = new ArrayList<>();
        List<OutcomeConditionVO.BlockedActionVO> blocked = new ArrayList<>();
        if (!mcp && row.referencedMilestoneId() == null && row.retiredAt() == null) {
            if (cancelled) {
                blocked.add(new OutcomeConditionVO.BlockedActionVO(OutcomeConditionVO.Action.RECORD_EVIDENCE,
                    OutcomeConditionVO.BlockReason.GOAL_CANCELLED));
                if (evidence != null) {
                    blocked.add(new OutcomeConditionVO.BlockedActionVO(OutcomeConditionVO.Action.WITHDRAW_EVIDENCE,
                        OutcomeConditionVO.BlockReason.GOAL_CANCELLED));
                }
            } else {
                actions.add(OutcomeConditionVO.Action.RECORD_EVIDENCE);
                if (evidence != null) {
                    actions.add(OutcomeConditionVO.Action.WITHDRAW_EVIDENCE);
                }
            }
        }
        return new OutcomeConditionVO(Long.toString(row.id()), row.version(), row.content(), reference, evidence,
            List.copyOf(actions), List.copyOf(blocked));
    }

    private static <T> long count(Map<T, Long> counts, T key) {
        return counts.getOrDefault(key, 0L);
    }

    private static DueHintVO deadlineHint(Goal goal, LocalDate today) {
        if (goal.deadlineDate() == null || goal.status() == Goal.Status.COMPLETED
            || goal.status() == Goal.Status.CANCELLED) {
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

    private static String string(Long id) {
        return id == null ? null : Long.toString(id);
    }

    private static PreviewRefVO ref(RefTargetType type, long id, String name) {
        return new PreviewRefVO(type, Long.toString(id), name, false);
    }
}
