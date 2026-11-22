package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ScheduleExceptionRevision;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写作息例外的生效历史。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface ScheduleExceptionRevisionMapper extends BaseMapper<ScheduleExceptionRevision> {
}
