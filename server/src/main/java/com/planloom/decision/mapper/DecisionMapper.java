package com.planloom.decision.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.decision.model.entity.Decision;
import com.planloom.decision.model.enums.DecisionStatus;
import com.planloom.decision.model.enums.LinkTargetType;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 读取决策与关系，并检查同一事务中的依赖可达性。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DecisionMapper extends BaseMapper<Decision> {
    /**
     * 查询可选状态与关联对象下的决策，按分组及更新时间排序。
     *
     * @param statuses 筛选状态
     * @param type 关联对象类型
     * @param id 关联对象标识
     * @return 匹配的决策
     */
    List<Decision> list(@Param("statuses") List<DecisionStatus> statuses, @Param("type") LinkTargetType type,
        @Param("id") Long id);

    /**
     * 批量读取决策关联。
     *
     * @param ids 决策标识的 JSON 数组
     * @return 关联行
     */
    List<LinkRow> links(String ids);

    /**
     * 批量读取直接依赖及其当前状态。
     *
     * @param ids 决策标识的 JSON 数组
     * @return 依赖行
     */
    List<DependencyRow> dependencies(String ids);

    /**
     * 按关联类型解析当前对象名称，规则采用正文。
     *
     * @param type 关联类型
     * @param ids 关联标识的 JSON 数组
     * @return 可解析的对象及名称
     */
    List<LinkName> linkNames(@Param("type") LinkTargetType type, @Param("ids") String ids);

    /**
     * 按最终的直接依赖集合检查成环。
     *
     * @param id 修改依赖的决策标识
     * @param targets 前置决策标识的 JSON 数组
     * @return 包含环的决策标识路径，未成环时为空
     */
    String cycle(@Param("id") long id, @Param("targets") String targets);

    /**
     * 以提交的集合替换关联时先清空旧集合。
     *
     * @param id 决策标识
     */
    void deleteLinks(long id);

    /**
     * 批量写入关联。
     *
     * @param id 决策标识
     * @param links 新的关联行
     */
    void insertLinks(@Param("id") long id, @Param("links") List<Link> links);

    /**
     * 以提交的集合替换依赖时先清空旧集合。
     *
     * @param id 决策标识
     */
    void deleteDependencies(long id);

    /**
     * 批量写入已验证的依赖。
     *
     * @param id 决策标识
     * @param targets 前置决策标识的 JSON 数组
     */
    void insertDependencies(@Param("id") long id, @Param("targets") String targets);

    /**
     * 读取决策删除记录。
     *
     * @param id 决策标识
     * @return 是否有删除记录
     */
    boolean deleted(long id);

    /** 持久化关联键。 */
    record Link(LinkTargetType type, long id) {
    }

    /** 指定类型的关联对象名称。 */
    record LinkName(long id, String name) {
    }

    /** 决策到关联对象的一条边。 */
    record LinkRow(long decisionId, LinkTargetType targetType, long targetId) {
        public Link key() {
            return new Link(targetType, targetId);
        }
    }

    /** 决策的一条直接依赖及前置决策摘要。 */
    record DependencyRow(long decisionId, long id, String question, DecisionStatus status) {
    }

    /**
     * 查找链接指向指定对象的决策。
     *
     * @param type 待删除的关联类型
     * @param id 待删除的关联标识
     * @return 关联的决策标识
     */
    List<Long> linkedDecisionIds(@Param("type") LinkTargetType type, @Param("id") long id);

    /**
     * 清理已经永久删除的对象的决策链接。
     *
     * @param type 已删除的对象类型
     * @param id 已删除的对象标识
     */
    void deleteTargetLinks(@Param("type") LinkTargetType type, @Param("id") long id);
}
