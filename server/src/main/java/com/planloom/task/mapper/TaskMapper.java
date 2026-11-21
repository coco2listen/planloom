package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.Task;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

/**
 * 任务的持久化读写。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface TaskMapper extends BaseMapper<Task> {

    /**
     * 从根任务沿父子关系读取各任务的根标识和祖先阻断状态。
     *
     * @return 一条任务对应一条层级记录
     */
    List<HierarchyRow> hierarchy();

    /**
     * 统计带引用的任务是否都已存在。
     *
     * @param ids 任务标识 JSON 列表
     * @return 已存在的任务数
     */
    long countReferences(String ids);

    /**
     * 批量读取计划内的有效执行时段。
     *
     * @return 按任务汇总的本身投入与开始事实
     */
    List<ExecutionRow> plannedSegments();

    /**
     * 批量读取计划外的有效执行时段。
     *
     * @return 按任务汇总的本身投入与开始事实
     */
    List<ExecutionRow> unplannedSegments();

    /**
     * 批量读取正式计划项产生的开始事实。
     *
     * @return 按任务汇总的开始事实
     */
    List<ExecutionRow> plannedStates();

    /**
     * 读取任务最近一次状态修订的时刻。
     *
     * @param taskId 任务标识
     * @return 修改时刻，无修订时为空
     */
    Long statusChangedAt(long taskId);

    /**
     * 读取标记为待确认变更主目标的任务。
     *
     * @return 任务标识列表
     */
    List<Long> pendingTaskIds();

    /**
     * 任务所属根节点和祖先阻断状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    record HierarchyRow(long taskId, long rootId, boolean blockedAncestor) {
    }

    /**
     * 同一执行事实来源的任务投入和最近执行时刻。
     *
     * @author silas
     * @since 2026-11-20
     */
    record ExecutionRow(long taskId, Long durationMillis, long lastExecutedAt) {
    }
}
