package com.planloom.pendingchange.mapper;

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
public interface PendingChangeMapper {
    /**
     * 写入完整的提议。
     *
     * @param change 保存的待确认变更
     */
    void insert(PendingChange change);

    /**
     * 插入完整的待确认变更。
     *
     * @param id 提议标识
     * @return 原始提议和结果
     */
    PendingChange find(long id);

    /**
     * 按标识读取原始提议与结果。
     *
     * @param type 主目标类型
     * @param id 主目标标识
     * @return 主目标当前待确认提议
     */
    PendingChange pending(@Param("type") PendingChangeTargetType type, @Param("id") long id);

    /**
     * 读取指定主目标当前唯一的待确认提议。
     *
     * @param id 原提议标识
     * @return 取代它的新提议标识
     */
    Long supersededBy(long id);

    /**
     * 查找取代当前提议的新记录。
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
     * 仅当提议仍待确认时更新处理结果。
     *
     * @param filter 列表过滤条件
     * @param beforeTime 游标所在时间
     * @param beforeId 游标所在提议
     * @param limit 最大行数
     * @return 符合条件的提议
     */
    List<PendingChange> page(@Param("filter") Filter filter, @Param("beforeTime") Long beforeTime,
        @Param("beforeId") Long beforeId, @Param("limit") int limit);

    /**
     * 按时间和确定性游标读取列表。
     *
     * @param filter 列表过滤条件
     * @return 符合条件的提议总数
     */
    long total(@Param("filter") Filter filter);

    /**
     * 统计符合筛选条件的全部提议。
     *
     * @param goalId 目标标识
     * @return 目标及其里程碑的所有待确认变更
     */
    List<PendingChange> forGoal(long goalId);

    /**
     * 按主目标统计待确认提议。
     *
     * @return 当前待确认变更的导航计数
     */
    Counts counts();

    /**
     * 读取目标和里程碑上所有待确认变更。
     *
     * @param type 主目标类型
     * @param id 主目标标识
     * @return 当前主目标的可展示信息
     */
    Target target(@Param("type") PendingChangeTargetType type, @Param("id") Long id);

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
     * 主目标读取结果及审核页面的目标归属。
     *
     * @author silas
     * @since 2026-11-20
     */
    record Target(String name, Long goalId, boolean deleted) {
    }
}
