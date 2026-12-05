package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.entity.Phase;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface PhaseMapper extends BaseMapper<Phase> {
    @Select("SELECT count(*) FROM task WHERE phase_id = #{phaseId}")
    long assignedTaskCount(long phaseId);
}
