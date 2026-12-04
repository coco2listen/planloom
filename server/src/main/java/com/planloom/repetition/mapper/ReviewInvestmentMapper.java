package com.planloom.repetition.mapper;

import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 按复习序列批量读取实际时段，正式版本和达标关联不重复计算物理时段。
 *
 * @author silas
 * @since 2026-12-03
 */
@Mapper
public interface ReviewInvestmentMapper {
    /**
     * 读取正式复习项名下的有效已结束时段。
     *
     * @param sequenceIds 复习序列标识的 JSON 数组
     * @return 各轮已结束的实际时段
     */
    @Select("""
        SELECT DISTINCT p.review_sequence_id AS sequence_id, p.review_round AS round,
            s.id, s.plan_item_id, s.unplanned_activity_id, s.business_date, s.started_at, s.ended_at
        FROM plan_version_item p
        JOIN execution_segment s ON s.plan_item_id = p.plan_item_id
        WHERE p.review_sequence_id IN (SELECT value FROM json_each(#{ids}))
          AND s.voided_at IS NULL AND s.ended_at IS NOT NULL
        """)
    public List<InvestmentRow> planned(@Param("ids") String sequenceIds);

    /**
     * 读取带复习关联的计划外活动名下的有效已结束时段。
     *
     * @param sequenceIds 复习序列标识的 JSON 数组
     * @return 各轮已结束的实际时段
     */
    @Select("""
        SELECT a.review_sequence_id AS sequence_id, a.review_round AS round,
            s.id, s.plan_item_id, s.unplanned_activity_id, s.business_date, s.started_at, s.ended_at
        FROM unplanned_activity a
        JOIN execution_segment s ON s.unplanned_activity_id = a.id
        WHERE a.review_sequence_id IN (SELECT value FROM json_each(#{ids}))
          AND a.voided_at IS NULL AND s.voided_at IS NULL AND s.ended_at IS NOT NULL
        """)
    public List<InvestmentRow> unplanned(@Param("ids") String sequenceIds);

    /**
     * 读取明确确认共享覆盖的载体名下的同一实际时段。
     *
     * @param sequenceIds 复习序列标识的 JSON 数组
     * @return 各轮已结束的实际时段
     */
    @Select("""
        SELECT p.review_sequence_id AS sequence_id, p.round_no AS round,
            s.id, s.plan_item_id, s.unplanned_activity_id, s.business_date, s.started_at, s.ended_at
        FROM review_pass p JOIN execution_segment s
          ON s.plan_item_id = p.plan_item_id OR s.unplanned_activity_id = p.unplanned_activity_id
        WHERE p.review_sequence_id IN (SELECT value FROM json_each(#{ids}))
          AND p.revoked_at IS NULL AND s.voided_at IS NULL AND s.ended_at <= p.confirmed_at
        """)
    public List<InvestmentRow> covered(@Param("ids") String sequenceIds);

    /**
     * 同一轮引用一次实际时段。
     *
     * @author silas
     * @since 2026-12-03
     */
    record InvestmentRow(long sequenceId, int round, long id, Long planItemId, Long unplannedActivityId,
        LocalDate businessDate, long startedAt, long endedAt) {
    }
}
