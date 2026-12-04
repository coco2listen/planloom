package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.TaskItemCollection;
import org.apache.ibatis.annotations.Mapper;

/**
 * 任务与条目集合的关联的持久化访问。
 *
 * @author silas
 * @since 2026-12-03
 */
@Mapper
public interface TaskItemCollectionMapper extends BaseMapper<TaskItemCollection> {}
