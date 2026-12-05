package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

/**
 * 持久化正式计划的计划项标识。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface PlanItemMapper extends BaseMapper<PlanItem> {
    @Update("UPDATE plan_item SET task_name = #{name} WHERE task_id = #{id}")
    int preserveTaskName(@Param("id") long id, @Param("name") String name);

    @Select("SELECT MAX(start_at) FROM plan_item WHERE business_date >= #{from}")
    Long latestFuturePlanStart(String from);

    @Update("""
        UPDATE plan_item AS item
        SET business_date = destination.business_date
        FROM business_day AS destination
        WHERE item.business_date >= #{from} AND destination.business_date >= #{from}
            AND item.start_at >= destination.start_at AND item.start_at < destination.end_at
            AND item.business_date <> destination.business_date
        """)
    void reassignPlanItems(String from);
}
