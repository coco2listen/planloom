package com.planloom.repetition.service;

import java.util.List;

/**
 * 提供永久删除承载记录所需的复习达标事实和清理。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface ReviewPassDeletionService {
    /**
     * 读取以指定计划外活动承载的全部达标记录。
     *
     * @param id 计划外活动标识
     * @return 按标识排序的达标简要信息
     */
    public List<Pass> forActivity(long id);

    /**
     * 仅清除已撤销且仍归属同一承载活动的达标记录。
     *
     * @param id 计划外活动标识
     */
    public void removeRevokedForActivity(long id);

    /**
     * 供永久删除预览核对的达标标识和撤销状态。
     *
     * @author silas
     * @since 2026-11-21
     */
    record Pass(long id, long sequence, int round, Long revokedAt) {
    }
}
