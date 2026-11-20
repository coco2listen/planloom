package com.planloom.setup.model.enums;

/**
 * 建立或升级规划空间的步骤。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupStep {
    /** 复核选定的规划空间位置。 */
    CHECK_LOCATION,
    /** 准备规划空间目录。 */
    CREATE_SPACE,
    /** 执行数据库结构迁移。 */
    MIGRATE_SCHEMA,
    /** 提交规划空间的首批业务设置。 */
    WRITE_INITIAL_CONFIG,
    /** 升级前创建并检查数据库备份。 */
    BACKUP_DATABASE,
    /** 检查迁移后数据库的结构、外键和完整性。 */
    VERIFY_DATABASE,
    /** 清理升级使用的临时备份。 */
    REMOVE_BACKUP
}
