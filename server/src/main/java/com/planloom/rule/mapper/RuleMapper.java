package com.planloom.rule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.rule.model.entity.Rule;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface RuleMapper extends BaseMapper<Rule> {
    List<RuleGoal> scopeGoals(@Param("ruleIds") List<Long> ruleIds);

    List<ReferencedGoal> lookupGoals(List<Long> goalIds);

    List<StatusCount> statusCounts(LocalDate today);

    void deleteGoals(long id);

    void insertGoals(@Param("id") long id, @Param("goalIds") List<Long> goalIds);

    void disableRulesLosingLastGoal(@Param("goalId") long goalId, @Param("updatedAt") long updatedAt);

    record ReferencedGoal(long goalId, String name, Status status) {
    }

    record RuleGoal(long ruleId, long goalId, String name, Status status) {
    }

    record StatusCount(String status, int count) {
    }
}
