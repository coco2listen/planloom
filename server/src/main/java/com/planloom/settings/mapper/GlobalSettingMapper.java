package com.planloom.settings.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.settings.model.entity.GlobalSetting;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface GlobalSettingMapper extends BaseMapper<GlobalSetting> {
}
