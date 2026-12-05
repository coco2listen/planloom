package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import java.util.List;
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
    @Select("SELECT published_at FROM business_day WHERE business_date = #{date}")
    Long publication(String date);

    @Select("""
        SELECT item.* FROM plan_item AS item
        JOIN business_day AS day USING (business_date)
        WHERE day.published_at IS NOT NULL AND item.start_at < #{end} AND item.end_at > #{start}
        ORDER BY item.start_at, item.id
        """)
    List<PlanItem> overlapping(@Param("start") long start, @Param("end") long end);

    @Select("""
        SELECT item.id, COALESCE(task.name, item.task_name, item.life_title) AS title
        FROM plan_item AS item LEFT JOIN task ON task.id = item.task_id
        WHERE item.id IN (SELECT value FROM json_each(#{ids}))
        """)
    List<ItemTitle> titles(String ids);

    record ItemTitle(long id, String title) {
    }

    @Update("UPDATE plan_item SET task_name = #{name} WHERE task_id = #{id}")
    int preserveTaskName(@Param("id") long id, @Param("name") String name);

    @Select("""
        SELECT MIN(start_at) AS earliest, MAX(start_at) AS latest
        FROM plan_item WHERE business_date >= #{from} HAVING COUNT(*) > 0
        """)
    PlanStartBounds futurePlanStartBounds(String from);

    record PlanStartBounds(long earliest, long latest) {
    }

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
