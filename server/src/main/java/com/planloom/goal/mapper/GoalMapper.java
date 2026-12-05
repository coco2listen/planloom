package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import java.time.LocalDate;
import java.util.List;
import com.planloom.common.DependencyGraph;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface GoalMapper extends BaseMapper<Goal> {
    @Select("SELECT id FROM phase WHERE goal_id = #{goalId} ORDER BY id")
    List<Long> phaseIds(long goalId);

    @Select("SELECT count(*) FROM task JOIN phase ON phase.id = task.phase_id WHERE phase.goal_id = #{goalId}")
    long assignedTaskCount(long goalId);

    default Goal selectActiveById(long id) {
        return selectById(id);
    }

    void insertPrecedence(PhasePrecedence precedence);

    default String findPrecedenceCycle(long goalId, List<PhasePrecedence> added, List<PhasePrecedence> removed) {
        Set<PhasePrecedence> edges = new LinkedHashSet<>(precedences(goalId));
        edges.removeAll(removed);
        edges.addAll(added);
        Map<Long, List<Long>> outgoing = new LinkedHashMap<>();
        edges.stream().sorted(java.util.Comparator.comparingLong(PhasePrecedence::predecessorPhaseId)
            .thenComparingLong(PhasePrecedence::successorPhaseId))
            .forEach(edge -> outgoing.computeIfAbsent(edge.predecessorPhaseId(), key -> new ArrayList<>())
                .add(edge.successorPhaseId()));
        return new DependencyGraph<>(outgoing).cycle()
            .map(path -> path.stream().map(String::valueOf).collect(Collectors.joining(","))).orElse(null);
    }

    void deletePrecedence(PhasePrecedence edge);

    void updateGoalProperties(Goal goal);

    long todoTaskCount(long goalId);

    void updatePhaseInfo(Phase phase);

    void updatePhaseStatus(Phase phase);

    List<Phase> phases(long goalId);

    default List<PhasePrecedence> precedences(long goalId) {
        return precedences(goalId, null);
    }

    List<PhasePrecedence> precedences(@Param("goalId") long goalId, @Param("phaseId") Long phaseId);

    @Select("""
        SELECT phase_id, COUNT(*) AS assigned,
          COUNT(*) FILTER (WHERE status = 'COMPLETED') AS done,
          COUNT(*) FILTER (WHERE status <> 'CANCELLED') AS total
        FROM task WHERE phase_id IN (SELECT value FROM json_each(#{ids})) GROUP BY phase_id
        """)
    List<PhaseTaskCount> phaseTaskCounts(String ids);

    @Select("""
        SELECT id AS task_id, phase_id FROM task WHERE phase_id IN (SELECT value FROM json_each(#{ids}))
        """)
    List<PhaseTask> phaseTasks(String ids);

    record PhaseTask(long taskId, long phaseId) {
    }

    record PhaseTaskCount(long phaseId, long assigned, long done, long total) {
        public static Phase.Status status(Phase phase, PhaseTaskCount count) {
            return count == null ? phase.status() : phase.effectiveStatus(count.done(), count.total());
        }
    }

    List<Goal> list(@Param("filters") GoalListQueryDTO filters, @Param("today") LocalDate today,
        @Param("dueEnd") LocalDate dueEnd);

    void updateGoalLifecycle(@Param("id") long id, @Param("status") Goal.Status status,
        @Param("archivedAt") Long archivedAt, @Param("time") long time);

}
