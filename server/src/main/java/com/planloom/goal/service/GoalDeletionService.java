package com.planloom.goal.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.goal.model.vo.GoalDeletionPreviewVO;

/**
 * 预览并永久删除目标。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface GoalDeletionService {
    /**
     * @param id 目标标识
     * @return 删除影响和确认依据
     */
    public GoalDeletionPreviewVO preview(long id);

    /**
     * @param id 目标标识
     * @param input 确认的对象版本和预览依据
     * @param key 幂等键
     * @return 删除或重放结果
     */
    public Replay<Void> delete(long id, PreviewedActionDTO input, String key);
}
