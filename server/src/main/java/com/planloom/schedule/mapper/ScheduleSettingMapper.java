package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ScheduleSetting;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写规划空间的全局作息设置。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ScheduleSettingMapper extends BaseMapper<ScheduleSetting> {}
