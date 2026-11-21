package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.entity.Milestone;
import org.apache.ibatis.annotations.Mapper;

/**
 * 按标识及单表条件读取里程碑。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface MilestoneMapper extends BaseMapper<Milestone> {}
