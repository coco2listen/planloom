package com.planloom.setup.model.enums;

/**
 * 现有数据库与应用的数据结构兼容性。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SchemaCompatibility {
    CURRENT,
    UPGRADE_REQUIRED,
    NEWER_THAN_APP,
    UNREADABLE
}
