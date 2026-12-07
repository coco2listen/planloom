package com.planloom.dayreview.mapper;

import com.planloom.execution.model.enums.ExecutionEnums.SegmentVoidSource;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface DayReviewMapper {
    @Select("""
        WITH actual AS MATERIALIZED (
            SELECT s.id, s.plan_item_id, s.unplanned_activity_id, s.started_at, s.ended_at, s.void_source,
                COALESCE(p.business_date, a.business_date) AS owner_date,
                p.task_id, COALESCE(p.task_name, p.life_title, a.name) AS owner_name,
                CASE WHEN s.voided_at IS NULL THEN s.ended_at - s.started_at END AS elapsed_ms,
                s.voided_at IS NULL AND s.ended_at IS NULL AS running,
                s.voided_at IS NULL AND s.ended_at IS NOT NULL AND (
                    p.review_sequence_id IS NOT NULL
                    OR (a.review_sequence_id IS NOT NULL AND a.voided_at IS NULL)
                    OR EXISTS (
                        SELECT 1 FROM review_pass rp
                        WHERE rp.plan_item_id = s.plan_item_id AND rp.confirmed_at >= s.ended_at
                    )
                    OR EXISTS (
                        SELECT 1 FROM review_pass rp
                        WHERE rp.unplanned_activity_id = s.unplanned_activity_id AND rp.confirmed_at >= s.ended_at
                    )
                ) AS review
            FROM execution_segment s
            LEFT JOIN plan_item p ON p.id = s.plan_item_id
            LEFT JOIN unplanned_activity a ON a.id = s.unplanned_activity_id
            WHERE s.business_date = #{date}
        ), activities AS (
            SELECT id FROM unplanned_activity WHERE business_date = #{date} AND voided_at IS NULL
            UNION
            SELECT unplanned_activity_id FROM actual
            WHERE unplanned_activity_id IS NOT NULL AND void_source IS NULL
        ), totals AS (
            SELECT
                (SELECT COALESCE(SUM((p.end_at - p.start_at) / 60000), 0)
                 FROM business_day d LEFT JOIN plan_item p USING (business_date)
                 WHERE d.business_date = #{date} AND d.published_at IS NOT NULL
                 GROUP BY d.business_date
                ) AS planned_minutes,
                COALESCE(SUM(elapsed_ms) FILTER (WHERE plan_item_id IS NOT NULL), 0) / 1000 AS planned_seconds,
                COALESCE(SUM(elapsed_ms) FILTER (WHERE unplanned_activity_id IS NOT NULL), 0) / 1000
                    AS unplanned_seconds,
                COALESCE(SUM(elapsed_ms), 0) / 1000 AS total_seconds,
                SUM(elapsed_ms) FILTER (WHERE review) / 1000 AS review_seconds,
                COUNT(DISTINCT plan_item_id) FILTER (WHERE elapsed_ms IS NOT NULL) AS items_with_records,
                (SELECT COUNT(*) FROM activities) AS unplanned_activity_count,
                COUNT(*) FILTER (WHERE running) AS unfinished_count,
                MIN(started_at) FILTER (WHERE running) AS unfinished_since
            FROM actual
        )
        SELECT totals.*, actual.id AS segment_id, COALESCE(actual.plan_item_id, actual.unplanned_activity_id) AS owner_id,
            actual.owner_date, COALESCE(t.name, actual.owner_name) AS owner_name,
            actual.plan_item_id IS NOT NULL AS planned,
            actual.started_at, actual.ended_at, actual.void_source
        FROM totals LEFT JOIN actual ON actual.owner_date <> #{date}
            OR (actual.plan_item_id IS NOT NULL AND NOT #{published})
        LEFT JOIN task t ON t.id = actual.task_id
        ORDER BY actual.started_at, actual.id
        """)
    List<ReviewRow> review(String date, boolean published);

    record ReviewRow(Long plannedMinutes, long plannedSeconds, long unplannedSeconds, long totalSeconds,
        Long reviewSeconds, long itemsWithRecords, long unplannedActivityCount, long unfinishedCount,
        Long unfinishedSince, Long segmentId, Long ownerId, String ownerDate, String ownerName,
        boolean planned, Long startedAt, Long endedAt, SegmentVoidSource voidSource) {
    }
}
