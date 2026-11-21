package com.planloom.task.service;

import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.vo.TaskDetailVO;
import com.planloom.task.model.vo.TaskDetailVO.PredecessorVO;
import com.planloom.task.model.vo.TaskDetailVO.SchedulabilityVO;
import com.planloom.task.model.vo.TaskDetailVO.SuccessorVO;
import com.planloom.task.model.vo.TaskDetailVO.TaskAttributionVO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import java.time.LocalDate;
import java.util.List;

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
     * @param mcp 是否为 MCP 渠道
     * @return 任务详情
     */
    public TaskDetailVO detail(long taskId, boolean mcp);

    /**
     * 读取排序、草稿保存及发布需要的当前排程条件和真实依赖状态。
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
     * 读取任务的属性和当前版本。
     *
     * @param taskId 任务标识
     * @param today 请求固定的业务日期
     * @param mcp 是否使用 MCP 渠道
     * @return 任务属性快照
     */
    public TaskVO view(long taskId, LocalDate today, boolean mcp);

    /**
     * 读取筛选并排序的任务。
     *
     * @param filters 已校验的筛选范围
     * @return 任务列表
     */
    public TaskListVO list(TaskListQueryDTO filters);
}
