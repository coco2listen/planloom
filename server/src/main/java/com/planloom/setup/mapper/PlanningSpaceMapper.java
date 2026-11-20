package com.planloom.setup.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.setup.model.entity.PlanningSpace;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写数据库中的规划空间初始化及使用信息。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface PlanningSpaceMapper extends BaseMapper<PlanningSpace> {}
