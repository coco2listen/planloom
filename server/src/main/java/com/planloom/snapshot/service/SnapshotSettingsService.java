package com.planloom.snapshot.service;

import com.planloom.snapshot.model.dto.UpdateSnapshotSettingsDTO;

/**
 * 管理 HTML 快照的备注与反馈开关。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface SnapshotSettingsService {
    /**
     * 保存备注与反馈开关，同事务记录幂等键及关闭时的失效状态。
     *
     * @param key 幂等键
     * @param request 编辑版本与开关值
     * @return 本次提交是否关闭了开关，需要在提交后刷新
     * @throws com.planloom.common.exception.BusinessException 编辑版本或幂等键不符合请求条件
     */
    public boolean updateSettings(String key, UpdateSnapshotSettingsDTO request);
}
