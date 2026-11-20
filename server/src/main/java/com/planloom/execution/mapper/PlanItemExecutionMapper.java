package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.PlanItemExecution;
import org.apache.ibatis.annotations.Mapper;

/**
 * 持久化正式计划项的执行状态和执行备注。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface PlanItemExecutionMapper extends BaseMapper<PlanItemExecution> {}
