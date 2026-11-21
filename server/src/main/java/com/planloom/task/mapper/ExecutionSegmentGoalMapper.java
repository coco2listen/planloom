package com.planloom.task.mapper;

import com.planloom.execution.model.entity.ExecutionSegment;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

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

    /**
     * 通过曾发布的计划项身份读取关联执行时段，避免同一时段按多个版本重复计算。
     *
     * @param taskId 任务标识
     * @param from 区间首日
     * @param to 区间末日
     * @return 范围内的计划内时段
     */
    @Select("""
        SELECT s.* FROM execution_segment s WHERE s.business_date BETWEEN #{from} AND #{to}
          AND s.plan_item_id IN (SELECT i.plan_item_id FROM plan_version_item i WHERE i.task_id = #{taskId})
        """)
    public List<ExecutionSegment> planned(@Param("taskId") long taskId, @Param("from") LocalDate from,
        @Param("to") LocalDate to);

    /**
     * 通过计划外活动读取关联执行时段，包括可以恢复的作废时段。
     *
     * @param taskId 任务标识
     * @param from 区间首日
     * @param to 区间末日
     * @return 范围内的计划外时段
     */
    @Select("""
        SELECT s.* FROM unplanned_activity a JOIN execution_segment s ON s.unplanned_activity_id = a.id
        WHERE a.task_id = #{taskId} AND a.business_date BETWEEN #{from} AND #{to}
        """)
    public List<ExecutionSegment> unplanned(@Param("taskId") long taskId, @Param("from") LocalDate from,
        @Param("to") LocalDate to);

    /**
     * 批量读取时段已物化的有效目标。
     *
     * @param segments JSON 数组中的时段标识
     * @return 已物化目标
     */
    @Select("""
        SELECT execution_segment_id AS segment_id, goal_id FROM execution_segment_goal
        WHERE execution_segment_id IN (SELECT value FROM json_each(#{segments}))
        """)
    public List<SegmentGoal> materialized(String segments);

    /**
     * 按开始时刻批量读取时段所属的任务归属区间。
     *
     * @param taskId 任务标识
     * @param segments JSON 数组中的时段标识
     * @return 更正前的历史区间目标
     */
    @Select("""
        SELECT DISTINCT s.id AS segment_id, p.goal_id
        FROM execution_segment s JOIN task_goal_period p ON p.task_id = #{taskId}
          AND p.valid_from_at <= s.started_at AND (p.valid_to_at IS NULL OR s.started_at < p.valid_to_at)
        WHERE s.id IN (SELECT value FROM json_each(#{segments}))
        """)
    public List<SegmentGoal> periodGoals(@Param("taskId") long taskId, @Param("segments") String segments);

    /**
     * 在重新物化前批量清除时段的目标集合。
     *
     * @param segments JSON 数组中的时段标识
     */
    @Delete("DELETE FROM execution_segment_goal WHERE execution_segment_id IN (SELECT value FROM json_each(#{segments}))")
    public void deleteForSegments(String segments);

    /**
     * 批量写入更正确认后的目标集合。
     *
     * @param rows JSON 数组中的时段及目标标识对
     */
    @Insert("""
        INSERT INTO execution_segment_goal (execution_segment_id, goal_id)
        SELECT value ->> '$.segmentId', value ->> '$.goalId' FROM json_each(#{rows})
        """)
    public void insertGoals(String rows);

    /**
     * 一个时段的一条目标归属。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record SegmentGoal(long segmentId, long goalId) {
    }
}
