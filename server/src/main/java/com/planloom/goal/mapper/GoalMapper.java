package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.task.model.enums.TaskStatus;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Stream;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface GoalMapper extends BaseMapper<Goal> {
    default Goal selectActiveById(long id) {
        Goal row = selectById(id);
        return row == null || row.deletedAt() != null ? null : row;
    }

    void insertPrecedence(PhasePrecedence precedence);

    default String findPrecedenceCycle(long goalId, List<PhasePrecedence> added, List<PhasePrecedence> removed) {
        String edits = Stream.concat(
            added.stream().map(edge -> List.of(edge.predecessorPhaseId(), edge.successorPhaseId(), 0L)),
            removed.stream().map(edge -> List.of(edge.predecessorPhaseId(), edge.successorPhaseId(), 1L)))
            .toList().toString();
        return findEditedPrecedenceCycle(goalId, edits);
    }

    String findEditedPrecedenceCycle(@Param("goalId") long goalId, @Param("edits") String edits);

    void deletePrecedence(PhasePrecedence edge);

    void updateMilestonePhase(Milestone milestone);

    void updateGoalProperties(Goal goal);

    long todoTaskCount(long goalId);

    void updatePhaseInfo(Phase phase);

    void updatePhaseStatus(Phase phase);

    List<Long> affectedRouteTasks(@Param("goalId") long goalId, @Param("phaseIds") List<Long> phaseIds,
        @Param("milestoneIds") List<Long> milestoneIds);

    void updateRouteVersion(@Param("id") long id, @Param("version") long version, @Param("now") long now);

    List<Phase> phases(long goalId);

    default List<PhasePrecedence> precedences(long goalId) {
        return precedences(goalId, null);
    }

    List<PhasePrecedence> precedences(@Param("goalId") long goalId, @Param("phaseId") Long phaseId);

    void updateMilestoneInfo(Milestone milestone);

    void retireCondition(@Param("id") long id, @Param("now") long now);

    default List<Milestone> milestones(long goalId) {
        return milestones(goalId, null);
    }

    List<Milestone> milestones(@Param("goalId") long goalId, @Param("phaseId") Long phaseId);

    List<ConditionRow> conditions(@Param("phaseIds") List<Long> phaseIds,
        @Param("milestoneIds") List<Long> milestoneIds);

    ConditionRow outcomeCondition(long id);

    List<Milestone> evidenceMilestones(List<Long> ids);

    List<EvidenceReferenceRow> currentEvidenceForTask(long taskId);

    void updateConditionEvidenceVersion(@Param("id") long id, @Param("version") long version, @Param("now") long now);

    List<EvidenceTaskRow> evidenceTasks(List<Long> ids);

    List<CountsRow> taskCounts(String ids);

    List<CountsRow> milestoneCounts(String ids);

    List<InvestmentRow> investment(@Param("ids") String ids, @Param("monthStart") LocalDate monthStart,
        @Param("nextMonth") LocalDate nextMonth);

    List<MilestoneTaskCount> milestoneTaskCounts(@Param("goalId") long goalId, @Param("milestoneId") Long milestoneId);

    List<Goal> list(@Param("filters") GoalListQueryDTO filters, @Param("today") LocalDate today,
        @Param("dueEnd") LocalDate dueEnd);

    void updateGoalLifecycle(@Param("id") long id, @Param("status") Goal.Status status,
        @Param("archivedAt") Long archivedAt, @Param("version") long version, @Param("time") long time);

    void updateMilestoneLifecycle(@Param("id") long id, @Param("status") Milestone.Status status,
        @Param("achievedAt") Long achievedAt, @Param("version") long version, @Param("time") long time);

    record GoalStatsRow(long goalId, long tasksDone, long tasksTotal, long milestonesDone, long milestonesTotal,
        Long totalInvestment, Long monthInvestment) {
    }

    record CountsRow(long goalId, long done, long total) {
    }

    record InvestmentRow(long goalId, Long total, Long month) {
    }

    record EvidenceTaskRow(long id, String name, TaskStatus status) {
    }

    record MilestoneTaskCount(long milestoneId, long count) {
    }

    record ConditionRow(long id, Long milestoneId, Long phaseId, String content, Long referencedMilestoneId,
        long version, Long evidenceId, String evidenceContent, String linkUrl, String localPath, Long taskId,
        Long recordedAt, Long evidenceChangedAt, Long retiredAt) {
    }

    record EvidenceReferenceRow(long conditionId, String content, long evidenceId) {
    }

}
