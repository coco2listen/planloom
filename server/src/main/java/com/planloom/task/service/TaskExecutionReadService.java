package com.planloom.task.service;

import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.enums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.task.model.dto.TaskExecutionFactSearchDTO;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;

public interface TaskExecutionReadService {
    public Map<Long, ExecutionRow> totals(Collection<Long> taskIds);

    public Map<Long, Investment> investments(Collection<Long> taskIds, LocalDate from, LocalDate until);

    record Investment(long totalMillis, long intervalMillis) {
        public Investment add(Investment other) {
            return new Investment(totalMillis + other.totalMillis, intervalMillis + other.intervalMillis);
        }
    }

    public Set<Long> pausedTasks(Collection<Long> taskIds, LocalDate date);

    public HistoryPage page(long taskId, String taskName, LocalDate before, int limit);

    public SearchPage search(long taskId, String taskName, TaskExecutionFactSearchDTO query);

    public Map<Long, List<QuickFeedbackVO>> quickFeedback(List<Long> planItemIds);

    record HistoryPage(List<RecentExecutionRow> rows, int total, LocalDate nextBefore) {
    }

    record SearchPage(List<RecentExecutionRow> rows, int total, String nextCursor) {
    }

    record ExecutionRow(long taskId, Long durationMillis, LocalDate firstExecutedDate, long lastExecutedAt,
        Long runningStartedAt) {
    }

    record RecentExecutionRow(SegmentOwnerType kind, long id, LocalDate businessDate, String title, String zoneId,
        Long plannedStartAt, Long plannedEndAt, ExecutionStatus executionStatus, Long durationMillis,
        Integer estimatedProgress, String executionPosition, String issue, String note, boolean noteVoided,
        Integer reviewRound,
        Long reviewPassConfirmedAt, DispositionKind disposition, LocalDate notBeforeDate,
        Long dayMillis, List<ExecutionSegment> segments) {
    }

}
