package com.planloom.snapshot.service;

import com.planloom.snapshot.model.enums.SnapshotStaleCause;
import java.time.Instant;

/**
 * 在业务写事务中建立快照状态或标记失效。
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

    /**
     * 在业务写事务中追加失效原因，保留最早时刻并推进失效序号。
     *
     * @param cause 失效原因
     * @param now 发生隐私相关变化的时刻
     */
    public void markStale(SnapshotStaleCause cause, Instant now);
}
