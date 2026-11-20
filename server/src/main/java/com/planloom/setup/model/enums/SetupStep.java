package com.planloom.setup.model.enums;

/**
 * 建立或升级规划空间的步骤。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupStep {
    CHECK_LOCATION,
    CREATE_SPACE,
    MIGRATE_SCHEMA,
    WRITE_INITIAL_CONFIG,
    BACKUP_DATABASE,
    VERIFY_DATABASE,
    REMOVE_BACKUP
}
