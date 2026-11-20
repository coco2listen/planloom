package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.generated.model.RepetitionSettingsVO;
import com.planloom.schedule.model.entity.ScheduleSetting;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ScheduleSettingMapper extends BaseMapper<ScheduleSetting> {
    @Select("""
            SELECT version, interval_days_1 AS round1_days, interval_days_2 AS round2_days,
              interval_days_3 AS round3_days, interval_days_4 AS round4_days, interval_days_5 AS round5_days
            FROM repetition_setting WHERE id = 1
            """)
    RepetitionSettingsVO repetitionDefaults();
}
