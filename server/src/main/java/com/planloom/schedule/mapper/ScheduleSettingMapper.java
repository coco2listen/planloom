package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.generated.model.RepetitionSettingsVO;
import com.planloom.schedule.model.entity.ScheduleSetting;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ScheduleSettingMapper extends BaseMapper<ScheduleSetting> {
    RepetitionSettingsVO repetitionDefaults();
}
