package com.planloom.task.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.task.model.dto.UpdateTaskNoteDTO;
import com.planloom.task.model.vo.TaskNoteVO;
import com.planloom.task.model.vo.TaskNotesVO;

/**
 * 维护正式任务和具名内部阶段的备注。
 *
 * @author silas
 * @since 2026-12-03
 */
public interface TaskNoteService {

    /**
     * 读取任务的备注，可限定一个内部阶段。
     *
     * @param taskId 任务标识
     * @param stageName 内部阶段名称，空引用表示不筛选
     * @return 符合条件的备注
     * @throws BusinessException 任务不存在或阶段名称无效
     */
    public TaskNotesVO list(long taskId, String stageName);

    /**
     * 保存或清空一个备注。
     *
     * @param taskId 任务标识
     * @param change 备注范围、种类和正文
     * @param mcp 是否由 MCP 调用
     * @return 当前有效的正文与更新时间
     * @throws BusinessException 任务不存在、已删除或阶段名称无效
     */
    public TaskNoteVO update(long taskId, UpdateTaskNoteDTO change, boolean mcp);
}
