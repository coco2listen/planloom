package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ScheduleException;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ScheduleExceptionMapper extends BaseMapper<ScheduleException> {
    @Select("""
        SELECT DISTINCT e.business_date
        FROM schedule_exception e
        JOIN schedule_exception_slot s ON s.schedule_exception_id = e.id
        WHERE s.activity_tag_id = #{id} AND e.business_date >= #{today}
        ORDER BY e.business_date
        """)
    List<String> referencedDates(@Param("id") long id, @Param("today") String today);
}
