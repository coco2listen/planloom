package com.planloom.goal.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.goal.model.vo.GoalDeletionPreviewVO;
import com.planloom.goal.model.vo.GoalHeaderVO.BlockReason;
import java.util.List;

/**
 * 预览并永久删除目标。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface GoalDeletionService {
    /**
     * 计算标题操作所需的删除限制。
     *
     * @param id 目标标识
     * @return 目标标题所需的删除限制
     */
    public List<BlockReason> restrictions(long id);

    /**
     * 读取目标删除预览，不提交任何业务变化。
     *
     * @param id 目标标识
     * @return 删除影响和确认依据
     */
    public GoalDeletionPreviewVO preview(long id);

    /**
     * 在同一写事务中重算预览并应用目标删除，识别幂等重放。
     *
     * @param id 目标标识
     * @param input 确认的对象版本和预览依据
     * @param key 幂等键
     * @return 删除或重放结果
     */
    public Replay<Void> delete(long id, PreviewedActionDTO input, String key);
}
