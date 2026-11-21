package com.planloom.rule.mapper;

import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.rule.model.entity.Rule;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 读取并保存规则、规则适用范围与最后一次已生效变更的来源。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface RuleMapper {
    /**
     * 按标识读取当前规则。
     *
     * @param id 规则标识
     * @return 当前规则，无匹配时为空
     */
    Rule find(long id);

    /**
     * 批量读取提议或规则页所需的规则。
     *
     * @param ids 规则标识数组
     * @return 当前可读取的规则
     */
    List<Rule> findByIds(List<Long> ids);

    /**
     * 按查询用途读取规则，规划读取包含日期和目标过滤。
     *
     * @param date 规划业务日期，无日期时为页面查询
     * @param includeDisabled 页面是否包含已停用的规则
     * @return 匹配的规则
     */
    List<Rule> list(@Param("date") LocalDate date,
        @Param("includeDisabled") boolean includeDisabled);

    /**
     * 批量读取规则关联的当前目标。
     *
     * @param ruleIds JSON 格式的规则标识数组
     * @return 按规则关联的目标
     */
    List<RuleGoal> scopeGoals(String ruleIds);

    /**
     * 按标识读取范围所引用的目标。
     *
     * @param goalIds 适用范围中的目标标识
     * @return 能读取的目标
     */
    List<ReferencedGoal> lookupGoals(List<Long> goalIds);

    /**
     * 已永久删除目标的标识，历史引用按此显示删除标记。
     *
     * @param goalIds 适用范围中的目标标识
     * @return 有永久删除记录的目标标识
     */
    List<Long> deletedGoals(List<Long> goalIds);

    /**
     * 批量读取已生效变更的来源。
     *
     * @param ruleIds JSON 格式的规则标识数组
     * @return 按规则标识返回来源及停用时刻
     */
    List<Provenance> provenance(String ruleIds);

    /**
     * 按当前业务日期统计所有规则。
     *
     * @param today 当前业务日期
     * @return 规则显示状态的计数
     */
    List<StatusCount> statusCounts(LocalDate today);

    /**
     * 创建规则。
     *
     * @param rule 初始规则
     */
    void insert(Rule rule);

    /**
     * 保存规则的最新版本。
     *
     * @param rule 修改后的规则
     */
    void update(Rule rule);

    /**
     * 移除规则的目标关联。
     *
     * @param id 规则标识
     */
    void deleteGoals(long id);

    /**
     * 写入规则关联的目标集合。
     *
     * @param id 规则标识
     * @param goalIds 本次保存的目标标识
     */
    void insertGoals(@Param("id") long id, @Param("goalIds") List<Long> goalIds);

    /**
     * 按目标查询适用范围受影响的规则。
     *
     * @param goalId 目标标识
     * @return 引用目标的规则标识
     */
    List<Long> rulesScopedToGoal(long goalId);

    /** 用于规则适用范围的目标当前状态。 */
    record ReferencedGoal(long goalId, String name, Status status, long version) {
    }

    /** 关联到规则的目标引用。 */
    record RuleGoal(long ruleId, long goalId, String name, Status status, long version) {
    }

    /** 版本来源。提议只有在确认后写入字段修订。 */
    record Provenance(long ruleId, long operationId, Long disabledOperationId) {
    }

    /** 按当前业务日期计算的状态计数。 */
    record StatusCount(String status, int count) {
    }
}
