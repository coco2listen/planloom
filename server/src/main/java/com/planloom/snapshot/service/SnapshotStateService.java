package com.planloom.snapshot.service;

import java.time.Instant;

/**
 * 在规划空间初始化时建立快照状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface SnapshotStateService {
    /**
     * 在已有写事务中建立快照状态的初始记录。
     *
     * @param now 初始化状态的写入时刻
     */
    public void initializeDefaults(Instant now);
}
