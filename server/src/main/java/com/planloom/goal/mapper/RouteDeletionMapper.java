package com.planloom.goal.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface RouteDeletionMapper {
    List<Condition> conditions(@Param("id") long id, @Param("phase") boolean phase);

    List<Condition> exitReferences(long id);

    void deleteConditions(String ids);

    record Condition(long id, String content, long version) {
    }

    List<Long> proved(@Param("phases") String phases, @Param("milestones") String milestones);

    List<Long> exitReferenced(String milestones);

    List<TaskAttribution> attributed(@Param("phases") String phases, @Param("milestones") String milestones);

    record TaskAttribution(Long phaseId, Long milestoneId) {
    }
}
