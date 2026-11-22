package com.planloom.snapshot.model.enums;

/**
 * 快照中仍可能存在需要清除的业务内容时记录的失效原因。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum SnapshotStaleCause {
    /** 永久删除了可能出现在快照中的内容。 */
    PERMANENT_DELETION,
    /** 已关闭快照中的备注与反馈。 */
    NOTES_EXCLUDED
}
