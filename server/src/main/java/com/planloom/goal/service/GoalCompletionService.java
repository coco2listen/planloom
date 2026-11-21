package com.planloom.goal.service;

import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.goal.model.vo.GoalCompletionPreviewVO;
import com.planloom.goal.model.vo.GoalHeaderVO;

/**
 * Web 目标完成确认和撤销的事务入口。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface GoalCompletionService {
    /**
     * @param id 目标标识
     * @param request 当前目标版本
     * @return 预览依据与受影响对象
     */
    public GoalCompletionPreviewVO preview(long id, VersionedActionDTO request);

    /**
     * @param id 目标标识
     * @param request 目标版本和已确认的预览依据
     * @param key 幂等键
     * @return 写入后的目标信息
     */
    public GoalHeaderVO complete(long id, PreviewedActionDTO request, String key);

    /**
     * @param id 目标标识
     * @param request 当前目标版本
     * @param key 幂等键
     * @return 写入后的目标信息
     */
    public GoalHeaderVO undo(long id, VersionedActionDTO request, String key);
}
