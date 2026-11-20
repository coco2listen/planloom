package com.planloom.setup.model.enums;

/**
 * 可能同步规划空间的云服务提供商。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum CloudSyncProvider {
    /** 由 iCloud Drive 同步。 */
    ICLOUD_DRIVE,
    /** 由 Dropbox 同步。 */
    DROPBOX,
    /** 由 OneDrive 同步。 */
    ONEDRIVE,
    /** 由 Google Drive 同步。 */
    GOOGLE_DRIVE,
    /** 由 Box 同步。 */
    BOX,
    /** 由其他云同步服务管理。 */
    OTHER
}
