package com.planloom.task.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.task.model.vo.TaskDeletionPreviewVO;

/**
 * 预览并永久删除任务。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface TaskDeletionService {
    /**
     * 读取任务删除预览，不提交任何业务变化。
     *
     * @param id 任务标识
     * @return 删除影响和确认依据
     */
    public TaskDeletionPreviewVO preview(long id);

    /**
     * 在同一写事务中重算预览并应用任务删除，识别幂等重放。
     *
     * @param id 任务标识
     * @param input 确认的对象版本和预览依据
     * @param key 幂等键
     * @return 删除或重放结果
     */
    public Replay<Void> delete(long id, PreviewedActionDTO input, String key);
}
