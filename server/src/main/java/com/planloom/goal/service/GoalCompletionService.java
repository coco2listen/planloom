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
     * 预览目标完成及其关联影响。
     *
     * @param id 目标标识
     * @param request 当前目标版本
     * @return 预览依据与受影响对象
     */
    public GoalCompletionPreviewVO preview(long id, VersionedActionDTO request);

    /**
     * 校验并执行用户确认的目标完成操作。
     *
     * @param id 目标标识
     * @param request 目标版本和已确认的预览依据
     * @param key 幂等键
     * @return 写入后的目标信息
     */
    public GoalHeaderVO complete(long id, PreviewedActionDTO request, String key);

    /**
     * 撤销目标完成并恢复受本次完成影响的阶段。
     *
     * @param id 目标标识
     * @param request 当前目标版本
     * @param key 幂等键
     * @return 写入后的目标信息
     */
    public GoalHeaderVO undo(long id, VersionedActionDTO request, String key);
}
