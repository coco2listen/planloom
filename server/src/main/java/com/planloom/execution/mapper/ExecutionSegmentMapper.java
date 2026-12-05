package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ExecutionSegmentMapper extends BaseMapper<ExecutionSegment> {
    @Select("""
        <script>
        SELECT s.* FROM execution_segment s
        WHERE s.voided_at IS NULL AND (s.ended_at IS NULL OR s.ended_at &gt; #{start})
          <if test="excludedId != null">AND s.id != #{excludedId}</if>
          <if test="end != null">AND s.started_at &lt; #{end}</if>
        </script>
        """)
    public List<ExecutionSegment> overlaps(@Param("start") long start, @Param("end") Long end,
        @Param("excludedId") Long excludedId);
}
