package com.planloom.settings.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.settings.model.entity.BusinessDay;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface BusinessDayMapper extends BaseMapper<BusinessDay> {
    boolean scheduleConfigured(@Param("date") String date);

    int references(@Param("date") String date);
}
