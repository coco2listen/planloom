package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ScheduleException;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 读写作息例外，查询活动标签在例外时段中的引用。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ScheduleExceptionMapper extends BaseMapper<ScheduleException> {
    /**
     * 查询从当前业务日期起引用指定活动标签的作息例外。
     *
     * @param id 活动标签标识
     * @param today 当前业务日期，采用 ISO 日期格式
     * @return 含引用的业务日期，去重后按日期升序排列
     */
    public List<String> referencedDates(@Param("id") long id, @Param("today") String today);

    /**
     * 检查业务日内是否曾有作息例外生效。
     *
     * @param date 业务日期，采用 ISO 格式
     * @param dayStart 业务日起点的 epoch 毫秒
     * @param dayEnd 业务日终点的 epoch 毫秒
     * @return 曾有任何例外生效时为 true
     */
    public boolean hasEffectiveRevision(@Param("date") String date,
        @Param("dayStart") long dayStart, @Param("dayEnd") long dayEnd);
}
