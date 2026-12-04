package com.planloom.dayreview.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 旧版复盘确认的只读历史。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface DayReviewMapper {
    /**
     * 按原业务日期读取旧版确认时刻。
     *
     * @param date 业务日期
     * @return 历史确认时刻（UTC 毫秒），没有旧记录时为空
     */
    @Select("SELECT confirmed_at FROM day_review_confirmation WHERE business_date = #{date}")
    Long historicalConfirmedAt(@Param("date") String date);
}
