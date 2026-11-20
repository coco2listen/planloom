package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import org.apache.ibatis.annotations.Mapper;

/**
 * 持久化计划项和计划外活动共用的执行时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ExecutionSegmentMapper extends BaseMapper<ExecutionSegment> {}
