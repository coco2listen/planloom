package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ScheduleTemplateVersion;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写作息模板的生效日期与版本记录。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ScheduleTemplateVersionMapper extends BaseMapper<ScheduleTemplateVersion> {}
