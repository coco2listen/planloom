package com.planloom.snapshot.model.enums;

/**
 * 正式快照文件的当前状态，与生成任务是否正在运行分别记录。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum SnapshotFileState {
    NONE, CURRENT, STALE, REMOVED, RESIDUE
}
