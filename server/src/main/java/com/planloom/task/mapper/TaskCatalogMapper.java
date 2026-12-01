package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.TaskCatalogRow;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读取任务列表所需的持久化属性。
 *
 * @author silas
 * @since 2026-12-01
 */
@Mapper
public interface TaskCatalogMapper extends BaseMapper<TaskCatalogRow> {}
