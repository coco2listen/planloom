package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ScheduleExceptionSlot;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写属于某个作息例外的时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ScheduleExceptionSlotMapper extends BaseMapper<ScheduleExceptionSlot> {}
