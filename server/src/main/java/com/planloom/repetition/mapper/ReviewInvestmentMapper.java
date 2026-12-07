package com.planloom.repetition.mapper;

import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewInvestmentVO;
import com.planloom.repetition.service.ReviewRoundQueryService.ReviewRoundKey;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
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
    List<InvestmentRow> investments(@Param("ids") String sequenceIds);

    default Map<ReviewRoundKey, List<ReviewInvestmentVO>> investments(Set<Long> sequenceIds) {
        if (sequenceIds.isEmpty()) {
            return Map.of();
        }
        return investments(sequenceIds.toString()).stream()
            .collect(Collectors.groupingBy(row -> new ReviewRoundKey(row.sequenceId(), row.round()),
                Collectors.mapping(row -> {
                    boolean planned = row.planItemId() != null;
                    return new ReviewInvestmentVO(row.businessDate(), Long.toString(row.id()),
                        planned ? SegmentOwnerType.PLAN_ITEM : SegmentOwnerType.UNPLANNED_ACTIVITY,
                        Long.toString(planned ? row.planItemId() : row.unplannedActivityId()),
                        Instant.ofEpochMilli(row.startedAt()), Instant.ofEpochMilli(row.endedAt()));
                }, Collectors.toList())));
    }

    record InvestmentRow(long sequenceId, int round, long id, Long planItemId, Long unplannedActivityId,
        LocalDate businessDate, long startedAt, long endedAt) {
    }
}
