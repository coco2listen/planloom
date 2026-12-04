package com.planloom.pendingchange.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.pendingchange.model.entity.PendingChange;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 持久化提议，读取审核列表和按主目标归属的计数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface PendingChangeMapper extends BaseMapper<PendingChange> {
    /**
     * 读取指定主目标当前唯一的待确认提议。
     *
     * @param type 主目标类型
     * @param id 主目标标识
     * @return 主目标当前待确认提议
     */
    PendingChange pending(@Param("type") PendingChangeTargetType type, @Param("id") long id);

    /**
     * 仅当提议仍待确认时更新处理结果。
     *
     * @param id 提议标识
     * @param status 处理结果
     * @param reason 失效原因或拒绝理由
     * @param targetId 处理后主目标
     * @param operation 操作标识
     * @param time 处理时刻
     * @return 更新行数
     */
    int resolve(@Param("id") long id, @Param("status") PendingChangeStatus status, @Param("reason") String reason,
        @Param("targetId") Long targetId, @Param("operation") long operation, @Param("time") long time);

    /**
     * 按游标读取符合条件的提议。
     *
     * @param filter 列表过滤条件
     * @param milestoneIds 按目标过滤时关联的里程碑 JSON 标识
     * @param beforeTime 游标所在时间
     * @param beforeId 游标所在提议
     * @param limit 最大行数
     * @return 符合条件的提议
     */
    List<PendingChange> page(@Param("filter") Filter filter, @Param("milestoneIds") String milestoneIds,
        @Param("beforeTime") Long beforeTime,
        @Param("beforeId") Long beforeId, @Param("limit") int limit);

    /**
     * 统计符合筛选条件的全部提议。
     *
     * @param filter 列表过滤条件
     * @param milestoneIds 按目标过滤时关联的里程碑 JSON 标识
     * @return 符合条件的提议总数
     */
    long total(@Param("filter") Filter filter, @Param("milestoneIds") String milestoneIds);

    /**
     * 读取目标和里程碑上所有待确认变更。
     *
     * @param goalId 目标标识
     * @param milestoneIds 所属里程碑 JSON 标识
     * @return 目标及其里程碑的所有待确认变更
     */
    List<PendingChange> forGoal(@Param("goalId") long goalId, @Param("milestoneIds") String milestoneIds);

    /**
     * 读取规则及未创建规则的全部待确认变更。
     *
     * @return 规则页可审核的提议
     */
    List<PendingChange> forRules();

    /**
     * 按主目标统计待确认提议。
     *
     * @return 当前待确认变更的导航计数
     */
    Counts counts();

    /**
     * 批量检查提议是否已被取代。
     *
     * @param ids 提议标识的 JSON 数组
     * @return 已取代这些提议的新提议标识
     */
    List<Superseding> superseding(String ids);

    /**
     * 批量识别经确认执行的操作。
     *
     * @param ids 操作标识的 JSON 数组
     * @return 待确认变更执行后生效的操作标识
     */
    List<Long> appliedOperations(String ids);

    /** 提议及取代它的提议。 */
    record Superseding(long original, long replacement) {
    }

    /**
     * 审核列表的组合过滤条件。
     *
     * @author silas
     * @since 2026-11-20
     */
    record Filter(List<PendingChangeStatus> statuses, PendingChangeTargetType type, Long id, Long goalId) {
    }

    /**
     * 主导航的按模块计数。
     *
     * @author silas
     * @since 2026-11-20
     */
    record Counts(int goals, int tasks, int rules) {
    }

    /**
     * 查找以指定对象为主目标的终态提议。
     *
     * @param keys 按删除顺序排列的对象键 JSON 数组
     * @return 按对象顺序分组，同一对象下从新到旧的提议
     */
    List<Long> terminalTarget(String keys);

    /**
     * 删除已进入终态的提议。
     *
     * @param id 要清理的终态提议标识
     */
    void deleteTerminal(long id);

    /**
     * 在任务永久删除时清理终态路线提议保存的该任务内容。
     *
     * @param taskId 待删除任务标识
     */
    public void redactRouteTask(@Param("taskId") long taskId);

    /**
     * 查找会受对象删除影响的待确认提议。
     *
     * @param keys 按预览顺序排列的对象键 JSON 数组
     * @return 按首次匹配的对象顺序、提议标识排列的唯一提议
     */
    List<Long> referencing(String keys);

    /**
     * 批量查找会被删除影响的对象。
     *
     * @param keys 目标下阶段和里程碑的对象键，JSON 数组
     * @return 待确认提议所涉及的对象键
     */
    List<String> referencedKeys(String keys);

    /**
     * JSON 损坏时沿用单对象查询的短路顺序。
     *
     * @param key 对象键
     * @param type 对象类型
     * @param id 对象标识
     * @return 涉及该对象的提议标识
     */
    List<Long> legacyReferencing(@Param("key") String key, @Param("type") String type, @Param("id") long id);

    /**
     * JSON 损坏时按原有的逐键存在性查询确定受影响对象。
     *
     * @param keys 对象键 JSON 数组
     * @return 待确认提议涉及的对象键
     */
    List<String> legacyReferencedKeys(String keys);
}
