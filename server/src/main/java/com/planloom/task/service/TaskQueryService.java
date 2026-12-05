package com.planloom.task.service;

import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.vo.TaskDetailVO;
import com.planloom.task.model.dto.TaskExecutionFactSearchDTO;
import com.planloom.task.model.vo.TaskExecutionFactsPageVO;
import com.planloom.task.model.vo.TaskExecutionHistoryPageVO;
import com.planloom.task.model.vo.TaskDetailVO.PredecessorVO;
import com.planloom.task.model.vo.TaskDetailVO.SchedulabilityVO;
import com.planloom.task.model.vo.TaskDetailVO.SuccessorVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskAttributionVO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskUnmetPredecessorVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.common.exception.PreviewRefVO;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

public interface TaskQueryService {
    public TaskDetailVO detail(long taskId);

    public TaskExecutionHistoryPageVO executionHistory(long taskId, String before, int limit);

    public TaskExecutionFactsPageVO searchExecutionFacts(long taskId, TaskExecutionFactSearchDTO query);

    public SchedulingFacts scheduling(long taskId);

    record SchedulingFacts(SchedulabilityVO schedulability, List<TaskAttributionVO> attributions,
        List<PredecessorVO> predecessors, List<SuccessorVO> successors) {
    }

    public Map<Long, PlanTaskFacts> planFacts(Set<Long> taskIds);

    public Map<Long, PlanTaskFacts> historicalPlanFacts(Set<Long> taskIds);

    public RouteTaskFacts routeTask(long taskId);

    record RouteTaskFacts(Long goalId, boolean cancellable) {
    }

    public Map<Long, List<GoalDependencyTask>> goalDependencyTasks(Set<Long> goalIds);

    record GoalDependencyTask(PreviewRefVO task, List<TaskUnmetPredecessorVO> unmetPredecessors) {
    }

    public Map<Long, ReviewTaskFacts> reviewFacts(Set<Long> taskIds);

    record ReviewTaskFacts(PreviewRefVO task, String lockedScope, String completionCriteria,
        SchedulabilityVO schedulability, SchedulabilityVO learningSchedulability) {
    }

    public boolean referencesExist(Set<Long> taskIds);

    public Map<Long, TaskReferenceFacts> referenceFacts(Set<Long> taskIds);

    record TaskReferenceFacts(String name, List<String> goalPath, List<PredecessorVO> predecessors) {
        public List<PredecessorVO> unmetPredecessors() {
            return predecessors.stream().filter(predecessor -> !predecessor.satisfied()).toList();
        }
    }

    record PlanTaskFacts(String name, List<String> goalPath, SchedulabilityVO schedulability,
        List<PredecessorVO> predecessors, boolean completable, boolean deleted) {
        public List<PredecessorVO> unmetPredecessors() {
            return predecessors.stream().filter(predecessor -> !predecessor.satisfied()).toList();
        }
    }

    public TaskVO view(long taskId, LocalDate today);

    public TaskListVO list(TaskListQueryDTO filters);

}
