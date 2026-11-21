package com.planloom.task.mapper;

import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 写入任务模块负责维护的执行时段目标归属。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ExecutionSegmentGoalMapper {
    /**
     * 清除指定执行时段的物化归属。
     *
     * @param segmentId 执行时段标识
     */
    @Delete("DELETE FROM execution_segment_goal WHERE execution_segment_id = #{segmentId}")
    public void deleteForSegment(long segmentId);

    /**
     * 将有效归属区间中的目标写入指定时段，每个目标保留一行。
     *
     * @param segmentId 执行时段标识
     * @param taskId 关联任务标识
     * @param startedAt 时段开始时间戳（毫秒）
     */
    @Insert("""
        INSERT INTO execution_segment_goal (execution_segment_id, goal_id)
        SELECT DISTINCT #{segmentId}, goal_id FROM task_goal_period
        WHERE task_id = #{taskId} AND valid_from_at <= #{startedAt}
          AND (valid_to_at IS NULL OR #{startedAt} < valid_to_at)
        """)
    public void insertFromPeriods(@Param("segmentId") long segmentId, @Param("taskId") long taskId,
        @Param("startedAt") long startedAt);
}
