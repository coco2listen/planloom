package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.UnplannedActivity;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Update;

/**
 * 持久化未纳入正式计划的活动记录。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface UnplannedActivityMapper extends BaseMapper<UnplannedActivity> {
    @Update("UPDATE unplanned_activity SET task_name = #{name} WHERE task_id = #{id}")
    int preserveTaskName(@Param("id") long id, @Param("name") String name);

}
