package com.planloom.repetition.mapper;

import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ReviewInvestmentMapper {
    @Select("""
        WITH sequences AS MATERIALIZED (SELECT value FROM json_each(#{ids})),
        references_to_carriers AS (
            SELECT p.review_sequence_id AS sequence_id, p.review_round AS round,
                p.id AS plan_item_id, NULL AS unplanned_activity_id, NULL AS confirmed_at
            FROM plan_item p
            WHERE p.review_sequence_id IN (SELECT value FROM sequences)
            UNION ALL
            SELECT a.review_sequence_id, a.review_round, NULL, a.id, NULL
            FROM unplanned_activity a
            WHERE a.review_sequence_id IN (SELECT value FROM sequences) AND a.voided_at IS NULL
            UNION ALL
            SELECT p.sequence_id, p.round_no, p.plan_item_id, p.unplanned_activity_id, p.confirmed_at
            FROM review_pass p
            WHERE p.sequence_id IN (SELECT value FROM sequences)
        ), carriers AS (
            SELECT sequence_id, round, plan_item_id, unplanned_activity_id,
                MAX(confirmed_at) AS confirmed_at, COUNT(confirmed_at) < COUNT(*) AS directly_linked
            FROM references_to_carriers
            GROUP BY sequence_id, round, plan_item_id, unplanned_activity_id
        )
        SELECT c.sequence_id, c.round, s.id, s.plan_item_id, s.unplanned_activity_id,
            s.business_date, s.started_at, s.ended_at
        FROM carriers c JOIN execution_segment s
            ON s.plan_item_id = c.plan_item_id OR s.unplanned_activity_id = c.unplanned_activity_id
        WHERE s.voided_at IS NULL AND s.ended_at IS NOT NULL
            AND (c.directly_linked OR s.ended_at <= c.confirmed_at)
        ORDER BY s.started_at, s.id
        """)
    public List<InvestmentRow> investments(@Param("ids") String sequenceIds);

    record InvestmentRow(long sequenceId, int round, long id, Long planItemId, Long unplannedActivityId,
        LocalDate businessDate, long startedAt, long endedAt) {
    }
}
