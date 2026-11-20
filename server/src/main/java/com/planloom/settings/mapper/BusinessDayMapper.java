package com.planloom.settings.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.settings.model.entity.BusinessDay;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface BusinessDayMapper extends BaseMapper<BusinessDay> {
    @Select("SELECT MAX(business_date) FROM business_day")
    String lastDate();

    @Select("SELECT MIN(business_date) FROM business_day")
    String firstDate();

    @Select("SELECT * FROM business_day WHERE start_at <= #{instant} AND end_at > #{instant}")
    BusinessDay at(long instant);

    @Select("SELECT EXISTS(SELECT 1 FROM week_template_version WHERE effective_from_date <= #{date})")
    boolean scheduleConfigured(String date);

    @Select("""
            SELECT CASE WHEN EXISTS(SELECT 1 FROM draft WHERE business_date = #{date}) THEN 1 ELSE 0 END
            + CASE WHEN EXISTS(SELECT 1 FROM day_plan WHERE business_date = #{date}) THEN 2 ELSE 0 END
            + CASE WHEN EXISTS(SELECT 1 FROM execution_segment WHERE business_date = #{date}) THEN 4 ELSE 0 END
            + CASE WHEN EXISTS(SELECT 1 FROM unplanned_activity WHERE business_date = #{date}) THEN 8 ELSE 0 END
            + CASE WHEN EXISTS(SELECT 1 FROM review_pass WHERE completion_business_date = #{date}) THEN 16 ELSE 0 END
            """)
    int references(String date);
}
