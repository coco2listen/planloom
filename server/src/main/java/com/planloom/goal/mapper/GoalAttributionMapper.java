package com.planloom.goal.mapper;

import com.planloom.goal.service.GoalAttributionService.GoalRow;
import com.planloom.goal.service.GoalAttributionService.PhaseRow;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface GoalAttributionMapper {
    @Select("SELECT id, name, status FROM goal WHERE id IN (SELECT value FROM json_each(#{ids}))")
    List<GoalRow> goals(String ids);

    @Select("SELECT id, goal_id, name, status FROM phase WHERE id IN (SELECT value FROM json_each(#{ids}))")
    List<PhaseRow> phases(String ids);

}
