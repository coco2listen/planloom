package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.UnplannedActivity;
import org.apache.ibatis.annotations.Mapper;

/**
 * 持久化未纳入正式计划的活动记录。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface UnplannedActivityMapper extends BaseMapper<UnplannedActivity> {}
