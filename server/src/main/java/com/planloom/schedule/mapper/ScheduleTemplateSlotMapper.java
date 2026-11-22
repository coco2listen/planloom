package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ScheduleTemplateSlot;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写属于某个作息模板版本的本地时刻定义。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ScheduleTemplateSlotMapper extends BaseMapper<ScheduleTemplateSlot> {}
