package com.planloom.snapshot.model.enums;

/**
 * 可以公开显示的快照生成失败原因。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum SnapshotFailureCode {
    DISK_FULL, PERMISSION_DENIED, ATOMIC_REPLACE_UNSUPPORTED, TIMEOUT, IO_ERROR, DATA_READ_FAILED
}
