package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ScheduleException;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface ScheduleExceptionMapper extends BaseMapper<ScheduleException> {

    public List<String> referencedDates(@Param("id") long id, @Param("today") String today);
}
