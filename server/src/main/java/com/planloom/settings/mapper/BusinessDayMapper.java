package com.planloom.settings.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.settings.model.entity.BusinessDay;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface BusinessDayMapper extends BaseMapper<BusinessDay> {
    @Select("""
        SELECT EXISTS (SELECT 1 FROM schedule_template_slot)
            OR EXISTS (SELECT 1 FROM schedule_exception WHERE business_date = #{date})
        """)
    boolean hasSchedule(String date);

    @Update("""
        UPDATE business_day AS destination
        SET published_at = (
            SELECT MIN(source.published_at)
            FROM plan_item AS item
            JOIN business_day AS source ON source.business_date = item.business_date
            WHERE item.business_date >= #{from}
                AND item.start_at >= destination.start_at AND item.start_at < destination.end_at
        )
        WHERE destination.business_date >= #{from} AND destination.published_at IS NULL
            AND EXISTS (
                SELECT 1 FROM plan_item AS item
                WHERE item.business_date >= #{from}
                    AND item.start_at >= destination.start_at AND item.start_at < destination.end_at
            )
        """)
    void publishPlanDestinations(String from);
}
