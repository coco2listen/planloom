package com.planloom.goal.converter;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper.ConditionRow;
import com.planloom.goal.mapper.GoalMapper.EvidenceTaskRow;
import com.planloom.goal.mapper.GoalMapper.GoalStatsRow;
import com.planloom.goal.mapper.GoalMapper.HistoryRow;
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
import com.planloom.goal.model.vo.GoalHistoryEntryVO;
import com.planloom.goal.model.vo.GoalListItemVO;
import com.planloom.goal.model.vo.GoalProgressVO;
import com.planloom.goal.model.vo.GoalProgressVO.MilestoneCountsVO;
import com.planloom.goal.model.vo.GoalProgressVO.ProgressRatioVO;
import com.planloom.goal.model.vo.GoalProgressVO.StatusCountsVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.OutcomeConditionVO;
import com.planloom.goal.model.vo.OutcomeConditionVO.EvidenceInvalidReason;
import com.planloom.goal.model.vo.OutcomeConditionVO.OutcomeEvidenceVO;
import com.planloom.goal.model.vo.PhaseVO;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/**
 * 将同一读取快照中的持久化数据组装为目标页面数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Component
@RequiredArgsConstructor
public class GoalReadConverter {
    private final ObjectMapper json;

    public GoalListItemVO item(Goal goal, GoalStatsRow stats, LocalDate today) {
        return new GoalListItemVO(Long.toString(goal.id()), goal.name(), goal.description(), goal.status(),
            goal.archivedAt() != null, stats.pending(), goal.priority(), goal.deadlineDate(), deadlineHint(goal, today),
            new ProgressRatioVO(stats.milestonesDone(), stats.milestonesTotal()),
            new ProgressRatioVO(stats.tasksDone(), stats.tasksTotal()), stats.totalInvestment(),
            stats.monthInvestment(),
            instant(goal.updatedAt()));
    }

    public GoalDetailVO detail(Goal goal, LocalDate today, boolean mcp, Long statusChangedAt, List<Phase> phases,
        List<PhasePrecedence> edges, List<Milestone> milestones, List<ConditionRow> conditions,
        List<EvidenceTaskRow> evidenceTasks, GoalStatsRow stats,
        List<MilestoneTaskCount> taskCounts, List<HistoryRow> history) {

        Map<Long, List<String>> predecessor =
            edges.stream().collect(Collectors.groupingBy(PhasePrecedence::successorPhaseId,
                Collectors.mapping(edge -> Long.toString(edge.predecessorPhaseId()), Collectors.toList())));
        Map<Long, List<String>> successor =
            edges.stream().collect(Collectors.groupingBy(PhasePrecedence::predecessorPhaseId,
                Collectors.mapping(edge -> Long.toString(edge.successorPhaseId()), Collectors.toList())));
        Map<Long, List<String>> milestoneIds = milestones.stream().filter(milestone -> milestone.phaseId() != null)
            .collect(Collectors.groupingBy(Milestone::phaseId,
                Collectors.mapping(milestone -> Long.toString(milestone.id()), Collectors.toList())));
        Map<Long, Milestone> milestonesById =
            milestones.stream().collect(Collectors.toMap(Milestone::id, Function.identity()));
        Map<Long, Long> linkedTasks =
            taskCounts.stream().collect(Collectors.toMap(MilestoneTaskCount::milestoneId, MilestoneTaskCount::count));
        Map<Long, EvidenceTaskRow> tasksById =
            evidenceTasks.stream().collect(Collectors.toMap(EvidenceTaskRow::id, Function.identity()));
        boolean cancelled = goal.status() == Goal.Status.CANCELLED;
        Map<Long, List<OutcomeConditionVO>> phaseConditions = conditions.stream().filter(row -> row.phaseId() != null)
            .collect(Collectors.groupingBy(ConditionRow::phaseId,
                Collectors.mapping(row -> condition(row, milestonesById, tasksById.get(row.taskId()), mcp, cancelled),
                    Collectors.toList())));
        Map<Long,
            List<OutcomeConditionVO>> milestoneConditions = conditions.stream().filter(row -> row.milestoneId() != null)
                .collect(Collectors.groupingBy(ConditionRow::milestoneId,
                    Collectors.mapping(
                        row -> condition(row, milestonesById, tasksById.get(row.taskId()), mcp, cancelled),
                        Collectors.toList())));
        Map<Long, Long> evidenceChanged =
            conditions.stream().filter(row -> row.milestoneId() != null && row.evidenceChangedAt() != null)
                .collect(Collectors.toMap(ConditionRow::milestoneId, ConditionRow::evidenceChangedAt, Long::max));
        List<PhaseVO> phaseViews = phases.stream()
            .map(phase -> phase(phase, predecessor.getOrDefault(phase.id(), List.of()),
                successor.getOrDefault(phase.id(), List.of()), phaseConditions.getOrDefault(phase.id(), List.of()),
                milestoneIds.getOrDefault(phase.id(), List.of()), cancelled))
            .toList();
        List<MilestoneVO> milestoneViews = milestones.stream().map(milestone -> milestone(milestone,
            milestoneConditions.getOrDefault(milestone.id(), List.of()), linkedTasks.getOrDefault(milestone.id(), 0L),
            evidenceChanged.get(milestone.id()), mcp, cancelled)).toList();
        Map<Phase.Status, Long> phaseCounts =
            phases.stream().collect(Collectors.groupingBy(Phase::status, Collectors.counting()));
        Map<Milestone.Status, Long> milestoneCounts =
            milestones.stream().collect(Collectors.groupingBy(Milestone::status, Collectors.counting()));
        GoalProgressVO progress = new GoalProgressVO(new StatusCountsVO(
            count(phaseCounts, Phase.Status.NOT_STARTED), count(phaseCounts, Phase.Status.IN_PROGRESS),
            count(phaseCounts, Phase.Status.COMPLETED), count(phaseCounts, Phase.Status.CANCELLED)),
            new MilestoneCountsVO(count(milestoneCounts, Milestone.Status.NOT_ACHIEVED),
                count(milestoneCounts, Milestone.Status.PAUSED),
                count(milestoneCounts, Milestone.Status.ACHIEVED), count(milestoneCounts, Milestone.Status.CANCELLED)),
            new ProgressRatioVO(stats.tasksDone(), stats.tasksTotal()), stats.totalInvestment(),
            stats.monthInvestment(),
            YearMonth.from(today));
        return new GoalDetailVO(header(goal, today, mcp, statusChangedAt), List.of(), phaseViews, milestoneViews,
            progress, history.stream().map(row -> history(goal, row)).toList());
    }

    private GoalHeaderVO header(Goal goal, LocalDate today, boolean mcp, Long statusChangedAt) {
        List<Action> actions = new ArrayList<>();
        actions.add(Action.UPDATE);
        if (goal.status() == Goal.Status.ACTIVE) {
            actions.addAll(List.of(Action.PAUSE, Action.CANCEL));
            if (!mcp) {
                actions.add(Action.COMPLETE);
            }
        } else if (goal.status() == Goal.Status.PAUSED) {
            actions.addAll(List.of(Action.RESUME, Action.CANCEL));
        } else if (!mcp) {
            if (goal.status() == Goal.Status.COMPLETED) {
                actions.add(Action.UNDO_COMPLETION);
            }
            actions.add(goal.archivedAt() == null ? Action.ARCHIVE : Action.UNARCHIVE);
        }
        return new GoalHeaderVO(Long.toString(goal.id()), goal.version(), goal.name(), goal.status(),
            instant(goal.archivedAt()),
            instant(statusChangedAt), goal.description(), goal.currentLevel(), goal.expectedOutcome(),
            goal.completionCriteria(),
            goal.deadlineDate(), goal.resourceLimits(), goal.priority(), deadlineHint(goal, today),
            List.copyOf(actions), List.of());
    }

    private static PhaseVO phase(Phase phase, List<String> predecessors, List<String> successors,
        List<OutcomeConditionVO> conditions, List<String> milestoneIds, boolean cancelled) {
        return new PhaseVO(Long.toString(phase.id()), phase.version(), phase.name(), phase.description(),
            phase.status(),
            instant(phase.completedAt()), phase.skipConfirmedAt() != null, phase.displayOrder(), predecessors,
            successors,
            conditions, evidenceSummary(conditions), milestoneIds,
            cancelled ? List.of() : List.of(PhaseVO.Action.UPDATE_INFO),
            cancelled
                ? List.of(new PhaseVO.BlockedActionVO(PhaseVO.Action.UPDATE_INFO, PhaseVO.BlockReason.GOAL_CANCELLED))
                : List.of());
    }

    private static MilestoneVO milestone(Milestone milestone, List<OutcomeConditionVO> conditions, long linkedTasks,
        Long evidenceChangedAt, boolean mcp, boolean cancelled) {
        EvidenceSummaryVO evidence = evidenceSummary(conditions);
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
                if (!mcp) {
                    if (evidence.valid() == evidence.total()) {
                        actions.add(MilestoneVO.Action.ACHIEVE);
                    } else {
                        blocked.add(new MilestoneVO.BlockedActionVO(MilestoneVO.Action.ACHIEVE,
                            MilestoneVO.BlockReason.EVIDENCE_MISSING));
                    }
                }
            } else if (milestone.status() == Milestone.Status.PAUSED) {
                actions.addAll(List.of(MilestoneVO.Action.RESUME, MilestoneVO.Action.CANCEL));
            } else if (!mcp) {
                actions.add(MilestoneVO.Action.UNDO_ACHIEVEMENT);
            }
        }
        boolean modified = achieved && evidenceChangedAt != null && evidenceChangedAt > milestone.achievedAt();
        return new MilestoneVO(Long.toString(milestone.id()), milestone.version(), milestone.name(),
            milestone.description(),
            string(milestone.phaseId()), milestone.expectedDate(), milestone.status(), instant(milestone.achievedAt()),
            conditions, evidence, modified, achieved && evidence.valid() < evidence.total(), linkedTasks,
            List.copyOf(actions), List.copyOf(blocked));
    }

    private static OutcomeConditionVO condition(ConditionRow row, Map<Long, Milestone> milestones,
        EvidenceTaskRow evidenceTask, boolean mcp, boolean cancelled) {
        Milestone milestone = milestones.get(row.referencedMilestoneId());
        PreviewRefVO reference =
            milestone == null ? null : ref(RefTargetType.MILESTONE, milestone.id(), milestone.name());
        OutcomeEvidenceVO evidence = null;
        if (row.evidenceId() != null) {
            boolean valid = row.taskId() == null || (evidenceTask != null && "COMPLETED".equals(evidenceTask.status()));
            PreviewRefVO task =
                evidenceTask == null ? null : ref(RefTargetType.TASK, evidenceTask.id(), evidenceTask.name());
            evidence =
                new OutcomeEvidenceVO(string(row.evidenceId()), row.evidenceContent(), row.linkUrl(), row.localPath(),
                    task, valid, valid ? null : EvidenceInvalidReason.TASK_NOT_COMPLETED, instant(row.recordedAt()));
        }
        List<OutcomeConditionVO.Action> actions = new ArrayList<>();
        List<OutcomeConditionVO.BlockedActionVO> blocked = new ArrayList<>();
        if (!mcp && reference == null) {
            if (cancelled) {
                blocked.add(new OutcomeConditionVO.BlockedActionVO(OutcomeConditionVO.Action.RECORD_EVIDENCE,
                    OutcomeConditionVO.BlockReason.GOAL_CANCELLED));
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

    private GoalHistoryEntryVO history(Goal goal, HistoryRow row) {
        PreviewRefVO subject = ref(RefTargetType.GOAL, goal.id(), goal.name());
        GoalHistoryEntryVO.FieldChangeVO change =
            new GoalHistoryEntryVO.FieldChangeVO(subject, "NAME", textValue(row.oldValue()),
                textValue(row.newValue()), false);
        return new GoalHistoryEntryVO(Long.toString(row.operationId()), instant(row.occurredAt()), row.channel(),
            row.clientLabel(), row.operationType(), subject, List.of(change), null, null, null, null);
    }

    private FieldValue textValue(String value) {
        return value == null ? null : FieldValue.text(json.readValue(value, String.class));
    }

    private static EvidenceSummaryVO evidenceSummary(List<OutcomeConditionVO> conditions) {
        List<OutcomeEvidenceVO> evidence =
            conditions.stream().map(OutcomeConditionVO::evidence).filter(Objects::nonNull).toList();
        return new EvidenceSummaryVO(conditions.size(), evidence.size(),
            evidence.stream().filter(OutcomeEvidenceVO::valid).count());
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
