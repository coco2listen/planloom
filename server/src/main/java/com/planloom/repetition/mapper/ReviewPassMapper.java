package com.planloom.repetition.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.repetition.model.entity.ReviewPass;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ReviewPassMapper extends BaseMapper<ReviewPass> {
    @Select("""
        SELECT sequence_id AS review_sequence_id, round_no, actual_completion_business_date, confirmed_at
        FROM review_pass WHERE sequence_id IN (SELECT value FROM json_each(#{sequenceIds}))
        """)
    List<ReviewPass> taskSequencePasses(String sequenceIds);

    @Select("""
        SELECT plan_item_id, unplanned_activity_id, confirmed_at FROM review_pass
        WHERE plan_item_id IN (SELECT value FROM json_each(#{planItemIds}))
          OR unplanned_activity_id IN (SELECT value FROM json_each(#{activityIds}))
        """)
    List<ReviewPass> carrierConfirmations(@Param("planItemIds") String planItemIds,
        @Param("activityIds") String activityIds);
}
