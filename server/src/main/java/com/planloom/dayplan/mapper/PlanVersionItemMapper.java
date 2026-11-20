package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.dayplan.model.entity.PlanVersionItem;
import org.apache.ibatis.annotations.Mapper;

/**
 * 持久化正式计划各版本的计划项快照。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface PlanVersionItemMapper extends BaseMapper<PlanVersionItem> {
}
