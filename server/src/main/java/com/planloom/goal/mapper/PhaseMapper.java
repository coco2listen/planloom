package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.entity.Phase;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

/**
 * 按标识及单表条件读取阶段。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface PhaseMapper extends BaseMapper<Phase> {
    @Select("SELECT count(*) FROM task WHERE phase_id = #{phaseId}")
    long assignedTaskCount(long phaseId);
}
