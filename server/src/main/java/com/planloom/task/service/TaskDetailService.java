package com.planloom.task.service;

import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.task.model.vo.TaskDetailVO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 读取同一快照中的任务详情与待确认变更。
 *
 * @author silas
 * @since 2026-12-03
 */
@Service
@RequiredArgsConstructor
public class TaskDetailService {
    private final TaskQueryService queries;
    private final PendingChangeService pending;

    /**
     * 聚合任务详情及其待确认变更。
     *
     * @param taskId 任务标识
     * @param mcp 是否为 MCP 渠道
     * @return 任务详情和当前可执行操作
     * @throws com.planloom.common.exception.BusinessException 任务不存在
     */
    @Transactional(readOnly = true)
    public TaskDetailVO detail(long taskId, boolean mcp) {
        return queries.detail(taskId, mcp, pending.forTask(taskId, mcp));
    }
}
