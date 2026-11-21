package com.planloom.task.service.impl;

import com.planloom.task.mapper.ExecutionSegmentGoalMapper;
import com.planloom.task.service.TaskExecutionAttributionService;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 根据任务的前闭后开归属区间维护执行投入的目标集合。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class TaskExecutionAttributionServiceImpl implements TaskExecutionAttributionService {
    private final ExecutionSegmentGoalMapper goals;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void materialize(long segmentId, Long taskId, LocalDate businessDate, long startedAt) {
        goals.deleteForSegment(segmentId);
        if (taskId != null) {
            goals.insertFromPeriods(segmentId, taskId, startedAt);
        }
    }
}
