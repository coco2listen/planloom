package com.planloom.snapshot.model.enums;

/**
 * 快照中仍可能存在需要清除的业务内容时记录的失效原因。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum SnapshotStaleCause {
    PERMANENT_DELETION, NOTES_EXCLUDED
}
