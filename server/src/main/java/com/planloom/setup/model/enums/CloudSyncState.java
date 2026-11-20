package com.planloom.setup.model.enums;

/**
 * 规划空间位置的云同步状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum CloudSyncState {
    /** 未发现云同步迹象。 */
    NONE,
    /** 已识别为云同步目录。 */
    SYNCED,
    /** 位置可能由云服务同步。 */
    POSSIBLY_SYNCED
}
