package com.planloom.setup.model.enums;

/**
 * 初始化步骤的失败原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupFailureCode {
    DISK_FULL,
    PERMISSION_DENIED,
    LOCATION_CHANGED,
    MIGRATION_FAILED,
    INTEGRITY_CHECK_FAILED,
    BACKUP_FAILED,
    BACKUP_REMOVAL_FAILED,
    IO_ERROR,
    TIMEOUT
}
