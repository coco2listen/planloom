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
        SELECT sequence_id AS review_sequence_id, round_no, actual_completion_business_date, confirmed_at,
          plan_item_id, unplanned_activity_id FROM review_pass WHERE sequence_id = #{sequenceId} AND round_no = #{round}
        """)
    ReviewPass activeRound(@Param("sequenceId") long sequenceId, @Param("round") int round);

    @Select("""
        SELECT pass.sequence_id AS review_sequence_id, pass.round_no, pass.plan_item_id, pass.unplanned_activity_id,
          sequence.status AS sequence_status,
          pass.round_no = (SELECT MAX(later.round_no) FROM review_pass AS later
            WHERE later.sequence_id = pass.sequence_id) AS latest
        FROM review_pass AS pass JOIN review_sequence AS sequence ON sequence.id = pass.sequence_id
        WHERE pass.plan_item_id IN (SELECT value FROM json_each(#{planIds}))
          OR pass.unplanned_activity_id IN (SELECT value FROM json_each(#{activityIds}))
        """)
    List<CarrierState> carrierStates(@Param("planIds") String planIds, @Param("activityIds") String activityIds);

    record CarrierState(long reviewSequenceId, int roundNo, Long planItemId, Long unplannedActivityId,
        String sequenceStatus, boolean latest) {
    }

    @Select("""
        SELECT plan_item_id, unplanned_activity_id, confirmed_at FROM review_pass
        WHERE plan_item_id IN (SELECT value FROM json_each(#{planItemIds}))
          OR unplanned_activity_id IN (SELECT value FROM json_each(#{activityIds}))
        """)
    List<ReviewPass> carrierConfirmations(@Param("planItemIds") String planItemIds,
        @Param("activityIds") String activityIds);
}
