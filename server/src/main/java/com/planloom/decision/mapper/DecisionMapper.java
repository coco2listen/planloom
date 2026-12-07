package com.planloom.decision.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.decision.model.entity.Decision;
import com.planloom.decision.model.enums.DecisionEnums.DecisionStatus;
import com.planloom.decision.model.enums.DecisionEnums.LinkTargetType;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface DecisionMapper extends BaseMapper<Decision> {
    public List<Decision> list(@Param("statuses") List<DecisionStatus> statuses,
        @Param("type") LinkTargetType type, @Param("id") Long id);

    public List<LinkRow> links(@Param("ids") List<Long> ids);

    public List<DependencyRow> dependencies(@Param("ids") List<Long> ids);

    public List<LinkName> linkNames(@Param("type") LinkTargetType type, @Param("ids") List<Long> ids);

    @Update("UPDATE decision SET id = id WHERE id = #{id}")
    public int acquireWriteLock(long id);

    @Select("SELECT decision_id, depends_on_decision_id FROM decision_dependency ORDER BY decision_id, depends_on_decision_id")
    public List<DependencyEdge> dependencyEdges();

    public void deleteLinks(long id);

    public void insertLinks(@Param("id") long id, @Param("links") List<Link> links);

    public void deleteDependencies(long id);

    public void insertDependencies(@Param("id") long id, @Param("targets") List<Long> targets);

    public List<LinkRow> linkedTargets(@Param("type") LinkTargetType type, @Param("ids") List<Long> ids);

    public void deleteTargetLinks(@Param("type") LinkTargetType type, @Param("ids") List<Long> ids);

    public record Link(LinkTargetType type, long id) {
    }

    public record LinkName(long id, String name) {
    }

    public record LinkRow(long decisionId, LinkTargetType targetType, long targetId) {
        public Link key() {
            return new Link(targetType, targetId);
        }
    }

    public record DependencyRow(long decisionId, long id, String question, DecisionStatus status) {
    }

    public record DependencyEdge(long decisionId, long dependsOnDecisionId) {
    }
}
