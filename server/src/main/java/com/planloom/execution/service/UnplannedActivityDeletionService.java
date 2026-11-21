package com.planloom.execution.service;

import com.planloom.execution.model.vo.UnplannedActivityDeletionPreviewVO;

/**
 * 计划外活动的永久删除能力。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface UnplannedActivityDeletionService {
    /**
     * 在同一读取事务中读取影响范围、阻断和自由文本匹配。
     *
     * @param id 计划外活动标识
     * @return 展示和下一步确认使用的预览
     */
    public UnplannedActivityDeletionPreviewVO preview(long id);

    /**
     * 在写事务中复核用户确认的预览后，删除活动和关联事实，登记失效和幂等结果。
     *
     * @param id 计划外活动标识
     * @param baseVersion 用户确认时看到的版本
     * @param previewBasis 用户确认的预览依据
     * @param key 原始幂等键
     * @return 是否实际提交删除，用于提交后刷新
     */
    public boolean delete(long id, long baseVersion, String previewBasis, String key);
}
