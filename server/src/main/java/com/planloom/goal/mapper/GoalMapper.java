package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.dto.GoalRequestDTO.GoalListQueryDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.GoalPrecedence;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;

@Mapper
public interface GoalMapper extends BaseMapper<Goal> {
    @Select("SELECT id FROM phase WHERE goal_id = #{goalId} ORDER BY id")
    List<Long> phaseIds(long goalId);

    @Select("SELECT count(*) FROM task JOIN phase ON phase.id = task.phase_id WHERE phase.goal_id = #{goalId}")
    long assignedTaskCount(long goalId);

    default Goal selectActiveById(long id) {
        return selectById(id);
    }

    @Insert("""
        INSERT INTO goal_precedence (predecessor_goal_id, successor_goal_id)
        VALUES (#{predecessorGoalId}, #{successorGoalId})
        """)
    void insertGoalPrecedence(GoalPrecedence edge);

    @Delete("""
        DELETE FROM goal_precedence
        WHERE predecessor_goal_id = #{predecessorGoalId} AND successor_goal_id = #{successorGoalId}
        """)
    void deleteGoalPrecedence(GoalPrecedence edge);

    void insertPrecedence(PhasePrecedence precedence);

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
            return status(phase.status(), count);
        }

        public static Phase.Status status(Phase.Status status, PhaseTaskCount count) {
            return count == null ? status : status.effectiveStatus(count.done(), count.total());
        }
    }

    List<Goal> list(@Param("filters") GoalListQueryDTO filters, @Param("today") LocalDate today,
        @Param("dueEnd") LocalDate dueEnd);

    void updateGoalLifecycle(@Param("id") long id, @Param("status") Goal.Status status,
        @Param("archivedAt") Long archivedAt, @Param("time") long time);

}
