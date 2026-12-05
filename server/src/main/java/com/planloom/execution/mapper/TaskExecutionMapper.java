package com.planloom.execution.mapper;

import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.task.service.TaskExecutionReadService.ExecutionRow;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface TaskExecutionMapper {
    @Select("""
        SELECT plan.task_id, SUM(segment.ended_at - segment.started_at) AS total_millis,
          SUM(CASE WHEN segment.business_date >= #{from} AND segment.business_date < #{until}
            THEN segment.ended_at - segment.started_at ELSE 0 END) AS interval_millis
        FROM plan_item plan JOIN execution_segment segment ON segment.plan_item_id = plan.id
        WHERE plan.task_id IN (SELECT value FROM json_each(#{taskIds}))
          AND segment.voided_at IS NULL AND segment.ended_at IS NOT NULL GROUP BY plan.task_id
        """)
    List<InvestmentRow> plannedInvestment(@Param("taskIds") String taskIds, @Param("from") LocalDate from,
        @Param("until") LocalDate until);

    @Select("""
        SELECT activity.task_id, SUM(segment.ended_at - segment.started_at) AS total_millis,
          SUM(CASE WHEN segment.business_date >= #{from} AND segment.business_date < #{until}
            THEN segment.ended_at - segment.started_at ELSE 0 END) AS interval_millis
        FROM unplanned_activity activity JOIN execution_segment segment ON segment.unplanned_activity_id = activity.id
        WHERE activity.task_id IN (SELECT value FROM json_each(#{taskIds}))
          AND activity.voided_at IS NULL AND segment.voided_at IS NULL AND segment.ended_at IS NOT NULL
        GROUP BY activity.task_id
        """)
    List<InvestmentRow> unplannedInvestment(@Param("taskIds") String taskIds, @Param("from") LocalDate from,
        @Param("until") LocalDate until);

    record InvestmentRow(long taskId, long totalMillis, long intervalMillis) {
    }

    List<ExecutionRow> plannedSegments(String taskIds);

    List<ExecutionRow> unplannedSegments(String taskIds);

    List<PausedPlanItemRow> pausedPlanItems(String taskIds, String date);

    List<Long> pausedUnplannedTasks(String taskIds, String date);

    List<ExecutionRow> plannedStates(String taskIds);

    List<PlanItem> executionPlanRows(long taskId);

    List<PlanItem> executionPlanStates(String planIds);

    List<UnplannedActivity> executionActivityRows(long taskId);

    List<Long> executionSegmentOwners(String planIds);

    List<ExecutionSegment> recentSegments(@Param("planIds") String planIds, @Param("activityIds") String activityIds);

    record PausedPlanItemRow(long planItemId, long taskId) {
    }

}
