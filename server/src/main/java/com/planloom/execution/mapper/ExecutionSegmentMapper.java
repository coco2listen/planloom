package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import java.util.List;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 持久化计划项和计划外活动共用的执行时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ExecutionSegmentMapper extends BaseMapper<ExecutionSegment> {
    /**
     * 查询与指定半开区间相交的所有有效时段。早于区间起点的时段只有最近一段可能相交。
     *
     * @param start 区间开始时刻
     * @param end 区间结束时刻，空值表示仍运行
     * @param excludedId 查询时跳过的已有时段，空值表示不跳过
     * @return 相交的所有时段
     */
    @Select("""
        <script>
        SELECT s.* FROM execution_segment s INDEXED BY ix_execution_segment_active_start
        WHERE s.voided_at IS NULL
          AND s.started_at &gt;= coalesce((
            SELECT p.started_at FROM execution_segment p INDEXED BY ix_execution_segment_active_start
            WHERE p.voided_at IS NULL AND p.started_at &lt; #{start}
            <if test="excludedId != null">AND p.id != #{excludedId}</if>
            ORDER BY p.started_at DESC LIMIT 1
          ), #{start})
          AND (s.ended_at IS NULL OR s.ended_at &gt; #{start})
          <if test="excludedId != null">AND s.id != #{excludedId}</if>
          <if test="end != null">AND s.started_at &lt; #{end}</if>
        </script>
        """)
    public List<ExecutionSegment> overlaps(@Param("start") long start, @Param("end") Long end,
        @Param("excludedId") Long excludedId);

    /**
     * 从经过的截止点筛选当时仍在运行的计时，独立于实际耗时修订及历史作废。
     *
     * @param after 上一次检查时刻，不包含
     * @param now 本次检查时刻，包含
     * @return 到点时仍在运行的计时时段
     */
    @Select("""
        SELECT s.* FROM execution_segment s
        WHERE s.timer_deadline_at > #{after} AND s.timer_deadline_at <= #{now}
          AND (s.timer_stopped_at IS NULL OR s.timer_stopped_at > s.timer_deadline_at)
        """)
    public List<ExecutionSegment> dueTimerDeadlines(@Param("after") long after, @Param("now") long now);

    /**
     * 预留通知发送机会，在系统调用失败或时钟回拨后仍维持每项最多一次。
     *
     * @param key 带执行对象类型的标识
     * @return 新增的记录条数
     */
    @Insert("INSERT INTO execution_deadline_notice (carrier_key) VALUES (#{key}) ON CONFLICT DO NOTHING")
    public int claimDeadlineNotice(@Param("key") String key);
}
