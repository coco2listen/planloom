package com.planloom.task.service;

import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import java.time.LocalDate;

/**
 * 任务读取能力，供写入回读及任务列表使用。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskQueryService {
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
