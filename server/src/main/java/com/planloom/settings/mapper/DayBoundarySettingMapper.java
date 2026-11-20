package com.planloom.settings.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.settings.model.entity.DayBoundarySetting;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写按业务日期生效的日界与业务时区配置历史。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DayBoundarySettingMapper extends BaseMapper<DayBoundarySetting> {}
