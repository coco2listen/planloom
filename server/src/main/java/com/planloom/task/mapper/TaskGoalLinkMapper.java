package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.TaskGoalLink;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

/**
 * 任务当前归属的持久化读写。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface TaskGoalLinkMapper extends BaseMapper<TaskGoalLink> {

}
