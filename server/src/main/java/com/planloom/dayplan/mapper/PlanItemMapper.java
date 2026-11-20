package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import org.apache.ibatis.annotations.Mapper;

/**
 * 持久化草稿和正式计划共用的计划项标识。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface PlanItemMapper extends BaseMapper<PlanItem> {}
