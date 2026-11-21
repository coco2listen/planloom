package com.planloom.goal.mapper;

import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeCondition;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** 目标路线写入、整图校验与批量聚合读取。 */
@Mapper
public interface GoalMapper {
    void insertGoal(Goal goal);

    void insertPhase(Phase phase);

    void insertMilestone(Milestone milestone);

    void insertCondition(OutcomeCondition condition);

    void insertPrecedence(PhasePrecedence precedence);

    String findPrecedenceCycle(@Param("goalId") long goalId, @Param("added") List<PhasePrecedence> added);

    Goal findGoal(long id);

    void updateGoalProperties(Goal goal);

    boolean hasGoalImpact(long operationId);

    long openMilestoneCount(long goalId);

    long todoTaskCount(long goalId);

    Phase findPhase(long id);

    void updatePhaseInfo(Phase phase);

    void updateRouteVersion(@Param("id") long id, @Param("version") long version, @Param("now") long now);

    List<Phase> phases(long goalId);

    List<PhasePrecedence> precedences(long goalId);

    Milestone findMilestone(long id);

    void updateMilestoneInfo(Milestone milestone);

    void retireCondition(@Param("id") long id, @Param("now") long now);

    boolean deleted(@Param("type") String type, @Param("id") long id);

    List<Milestone> milestones(long goalId);

    List<ConditionRow> conditions(@Param("phaseIds") List<Long> phaseIds, @Param("milestoneIds") List<Long> milestoneIds);

    List<EvidenceTaskRow> evidenceTasks(List<Long> ids);

    List<CountsRow> taskCounts(List<Long> ids);

    List<CountsRow> milestoneCounts(List<Long> ids);

    List<InvestmentRow> investment(@Param("ids") List<Long> ids, @Param("monthStart") LocalDate monthStart,
        @Param("nextMonth") LocalDate nextMonth);

    List<Long> pendingGoalIds(List<Long> ids);

    List<MilestoneTaskCount> milestoneTaskCounts(long goalId);

    List<Goal> list(@Param("filters") GoalListQueryDTO filters, @Param("today") LocalDate today,
        @Param("dueEnd") LocalDate dueEnd);

    Long statusChangedAt(long goalId);

    List<HistoryRow> recentHistory(long goalId);

    String creationMappings(long operationId);

    record GoalStatsRow(long goalId, long tasksDone, long tasksTotal, long milestonesDone, long milestonesTotal,
        Long totalInvestment, Long monthInvestment, boolean pending) {}

    record CountsRow(long goalId, long done, long total) {}

    record InvestmentRow(long goalId, Long total, Long month) {}

    record EvidenceTaskRow(long id, String name, String status) {}

    record MilestoneTaskCount(long milestoneId, long count) {}

    record ConditionRow(long id, Long milestoneId, Long phaseId, String content, Long referencedMilestoneId,
        long version, Long evidenceId, String evidenceContent, String linkUrl, String localPath, Long taskId,
        Long recordedAt, Long evidenceChangedAt) {}

    record HistoryRow(long operationId, long occurredAt, OperationChannel channel, String clientLabel,
        String operationType, String oldValue, String newValue) {}
}
