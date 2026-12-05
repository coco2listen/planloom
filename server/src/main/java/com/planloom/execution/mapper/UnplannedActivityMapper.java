package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.UnplannedActivity;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface UnplannedActivityMapper extends BaseMapper<UnplannedActivity> {
    @Update("UPDATE unplanned_activity SET task_name = #{name} WHERE task_id = #{id}")
    int preserveTaskName(@Param("id") long id, @Param("name") String name);

}
