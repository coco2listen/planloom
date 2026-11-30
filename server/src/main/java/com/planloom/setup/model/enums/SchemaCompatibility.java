package com.planloom.setup.model.enums;

/**
 * 现有数据库与应用的数据结构兼容性。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SchemaCompatibility {
    /** 数据结构版本与当前应用一致。 */
    CURRENT,
    /** 数据库版本低于当前应用所需版本。 */
    UPGRADE_REQUIRED,
    /** V1 旧周模板需先保留，避免历史迁移丢失安排。 */
    LEGACY_WEEK_TEMPLATE,
    /** 数据库版本高于当前应用所支持的版本。 */
    NEWER_THAN_APP,
    /** 无法读取并确认数据库结构。 */
    UNREADABLE
}
