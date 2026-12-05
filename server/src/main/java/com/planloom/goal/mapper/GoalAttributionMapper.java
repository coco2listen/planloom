package com.planloom.goal.mapper;

import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.entity.Phase;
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

    record GoalRecord(long id, String name, Status status, Long archivedAt) {
    }

    record PhaseRecord(long id, long goalId, String name, Phase.Status status) {
    }
}
