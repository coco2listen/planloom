package com.planloom.setup.model.enums;

/**
 * 初始化步骤的失败原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupFailureCode {
    /** 存储空间不足。 */
    DISK_FULL,
    /** 本机文件或目录权限不足。 */
    PERMISSION_DENIED,
    /** 执行期间发现规划空间位置或内容发生变化。 */
    LOCATION_CHANGED,
    /** 数据库结构迁移失败。 */
    MIGRATION_FAILED,
    /** 数据库完整性校验失败。 */
    INTEGRITY_CHECK_FAILED,
    /** 升级前无法创建或验证备份。 */
    BACKUP_FAILED,
    /** 无法移除升级产生的临时备份。 */
    BACKUP_REMOVAL_FAILED,
    /** 文件或数据库读写失败。 */
    IO_ERROR,
    /** 初始化步骤超过允许的执行时间。 */
    TIMEOUT
}
