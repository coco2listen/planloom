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

/**
 * 任务读取能力，供写入回读及任务列表使用。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskQueryService {
    /**
     * 在固定业务时刻聚合任务详情。
     *
     * @param taskId 任务标识
     * @return 任务详情
     */
    public TaskDetailVO detail(long taskId);

    /**
     * 按业务日期倒序分页读取完整的任务执行记录。
     *
     * @param taskId 任务标识
     * @param before 下一页游标
     * @param limit 每页的业务日期数
     * @return 任务执行历史及日期总量
     */
    public TaskExecutionHistoryPageVO executionHistory(long taskId, String before, int limit);

    /**
     * 查找一项候选任务的执行事实并分页。
     *
     * @param taskId 任务标识
     * @param query 日期、字面文本及分页条件
     * @return 匹配的执行载体
     * @throws com.planloom.common.exception.BusinessException 任务不存在或查询无效
     */
    public TaskExecutionFactsPageVO searchExecutionFacts(long taskId, TaskExecutionFactSearchDTO query);

    /**
     * 读取安排正式计划需要的当前排程条件和真实依赖状态。
     *
     * @param taskId 任务标识
     * @return 同一事务中的排程事实
     */
    public SchedulingFacts scheduling(long taskId);

    /**
     * 任务归属路径、排程状态和当下的依赖事实。
     *
     * @author silas
     * @since 2026-11-20
     */
    record SchedulingFacts(SchedulabilityVO schedulability, List<TaskAttributionVO> attributions,
        List<PredecessorVO> predecessors, List<SuccessorVO> successors) {
    }

    /**
     * 在调用方事务内批量读取计划项关联任务的状态、显示归属和直接前置。
     *
     * @param taskIds 待查任务标识
     * @return 按标识索引的现存任务事实
     */
    public Map<Long, PlanTaskFacts> planFacts(Set<Long> taskIds);

    /**
     * 为正式计划与执行事实补全任务名称，包含因目标删除而退出当前工作的任务。
     *
     * @param taskIds 已绑定在历史记录上的任务标识
     * @return 按标识索引的任务事实，已删任务没有当前路径和可执行操作
     */
    public Map<Long, PlanTaskFacts> historicalPlanFacts(Set<Long> taskIds);

    /**
     * 在调用方事务中读取路线审批所需的当前任务、继承归属和取消影响。
     *
     * @param taskId 任务标识
     * @param cancellation 是否读取取消影响
     * @return 路线审批所需的任务事实
     * @throws com.planloom.common.exception.BusinessException 任务不存在
     */
    public RouteTaskFacts routeTask(long taskId, boolean cancellation);

    /**
     * 与路线审批有关的任务版本、范围、归属和取消影响。
     *
     * @author silas
     * @since 2026-12-03
     */
    record RouteTaskFacts(PreviewRefVO task, PreviewRefVO parent, long version, long rootId, long rootVersion,
        boolean cancellable, String executionScope, String completionCriteria, List<PreviewRefVO> affectedGoals,
        List<PreviewRefVO> dependentTasks, List<PreviewRefVO> blockedDescendants) {
    }

    /**
     * 批量读取目标当前归属的待办任务和未满足的直接前置。
     *
     * @param goalIds 目标标识
     * @return 各目标按任务去重的待办任务
     */
    public Map<Long, List<GoalDependencyTask>> goalDependencyTasks(Set<Long> goalIds);

    /**
     * 归属目标的一项待办及其未满足的前置。
     *
     * @author silas
     * @since 2026-11-25
     */
    record GoalDependencyTask(PreviewRefVO task, List<TaskUnmetPredecessorVO> unmetPredecessors) {
    }

    /**
     * 批量读取复习轮次所需的原任务属性与复习可排程状态，保留已关联记录的任务引用。
     *
     * @param taskIds 原任务标识
     * @return 按标识索引的原任务事实
     */
    public Map<Long, ReviewTaskFacts> reviewFacts(Set<Long> taskIds);

    /**
     * 原任务完成后锁定的复习要求与当前排程条件。
     *
     * @author silas
     * @since 2026-11-21
     */
    record ReviewTaskFacts(PreviewRefVO task, String lockedScope, String completionCriteria,
        SchedulabilityVO schedulability, SchedulabilityVO learningSchedulability) {
    }

    /**
     * 确认全部任务引用仍存在。
     *
     * @param taskIds 待验证的任务标识
     * @return 全部任务都存在时为真
     */
    public boolean referencesExist(Set<Long> taskIds);

    public Map<Long, TaskReferenceFacts> referenceFacts(Set<Long> taskIds);

    record TaskReferenceFacts(String name, List<String> goalPath, List<PredecessorVO> predecessors) {
        public List<PredecessorVO> unmetPredecessors() {
            return predecessors.stream().filter(predecessor -> !predecessor.satisfied()).toList();
        }
    }

    /**
     * 正式计划使用的任务事实。
     *
     * @author silas
     * @since 2026-11-20
     */
    record PlanTaskFacts(String name, List<String> goalPath, SchedulabilityVO schedulability,
        List<PredecessorVO> predecessors, boolean completable, boolean deleted) {
        public List<PredecessorVO> unmetPredecessors() {
            return predecessors.stream().filter(predecessor -> !predecessor.satisfied()).toList();
        }
    }

    /**
     * 读取任务的属性和当前版本。
     *
     * @param taskId 任务标识
     * @param today 请求固定的业务日期
     * @return 任务属性快照
     */
    public TaskVO view(long taskId, LocalDate today);

    /**
     * 读取筛选并排序的任务。
     *
     * @param filters 已校验的筛选范围
     * @return 任务列表
     */
    public TaskListVO list(TaskListQueryDTO filters);

}
