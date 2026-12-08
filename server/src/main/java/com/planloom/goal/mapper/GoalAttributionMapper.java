package com.planloom.goal.mapper;

import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.entity.GoalPrecedence;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface GoalAttributionMapper {
    @Select("SELECT id, name, status, archived_at FROM goal WHERE id IN (SELECT value FROM json_each(#{ids}))")
    List<GoalRecord> goals(String ids);

    @Select("SELECT id, goal_id, name, status FROM phase WHERE id IN (SELECT value FROM json_each(#{ids}))")
    List<PhaseRecord> phases(String ids);

    @Select("SELECT id, goal_id, name, status FROM phase WHERE goal_id IN (SELECT value FROM json_each(#{goalIds}))")
    List<PhaseRecord> phasesByGoalIds(String goalIds);

    @Select("""
        SELECT goal_id, predecessor_phase_id, successor_phase_id FROM phase_precedence
        WHERE goal_id IN (SELECT value FROM json_each(#{goalIds}))
        ORDER BY predecessor_phase_id, successor_phase_id
        """)
    List<PhasePrecedence> phasePrecedences(String goalIds);

    @Select("""
        SELECT predecessor_goal_id, successor_goal_id FROM goal_precedence
        ORDER BY predecessor_goal_id, successor_goal_id
        """)
    List<GoalPrecedence> goalPrecedences();

    @Select("SELECT id AS phase_id, goal_id FROM phase ORDER BY id")
    List<PhaseMembership> phaseMemberships();

    @Select("""
        SELECT goal_id, predecessor_phase_id, successor_phase_id FROM phase_precedence
        ORDER BY predecessor_phase_id, successor_phase_id
        """)
    List<PhasePrecedence> allPhasePrecedences();

    record PhaseMembership(long phaseId, long goalId) {
    }

    record GoalRecord(long id, String name, Status status, Long archivedAt) {
    }

    record PhaseRecord(long id, long goalId, String name, Phase.Status status) {
    }
}
