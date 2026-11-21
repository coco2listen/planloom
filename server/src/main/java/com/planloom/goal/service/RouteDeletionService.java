package com.planloom.goal.service;

import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.goal.model.vo.PhaseDeletionPreviewVO;
import com.planloom.goal.model.vo.MilestoneDeletionPreviewVO;

/**
 * 读取阶段、里程碑的删除影响并执行明确确认的永久删除。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface RouteDeletionService {
    /**
     * 预览阶段及其关联数据的永久删除。
     *
     * @param id 阶段标识
     * @return 阶段删除预览
     */
    public PhaseDeletionPreviewVO previewPhase(long id);

    /**
     * 预览里程碑及其关联数据的永久删除。
     *
     * @param id 里程碑标识
     * @return 里程碑删除预览
     */
    public MilestoneDeletionPreviewVO previewMilestone(long id);

    /**
     * 按确认依据永久删除阶段。
     *
     * @param id 阶段标识
     * @param input 已确认版本与预览依据
     * @param key 幂等键
     */
    public void deletePhase(long id, PreviewedActionDTO input, String key);

    /**
     * 按确认依据永久删除里程碑。
     *
     * @param id 里程碑标识
     * @param input 已确认版本与预览依据
     * @param key 幂等键
     */
    public void deleteMilestone(long id, PreviewedActionDTO input, String key);
}
