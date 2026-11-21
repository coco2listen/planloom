package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.AttributionCorrection;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 按确认时序查询可应用于业务日期范围的更正。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface AttributionCorrectionMapper extends BaseMapper<AttributionCorrection> {
    /**
     * 读取与日期范围重叠的规则，时间相同时按雪花标识稳定排序。
     *
     * @param taskId 关联任务标识
     * @param from 区间首日
     * @param to 区间末日
     * @return 确认时序排列的更正
     */
    @Select("""
        SELECT * FROM attribution_correction WHERE task_id = #{taskId}
          AND date_from <= #{to} AND date_to >= #{from}
        ORDER BY confirmed_at, id
        """)
    public List<AttributionCorrection> intersecting(@Param("taskId") long taskId, @Param("from") LocalDate from,
        @Param("to") LocalDate to);
}
