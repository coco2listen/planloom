package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.TaskGoalPeriod;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

/**
 * 任务归属历史区间的持久化读写。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface TaskGoalPeriodMapper extends BaseMapper<TaskGoalPeriod> {

}
