package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.TaskCatalogRow;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface TaskCatalogMapper extends BaseMapper<TaskCatalogRow> {}
