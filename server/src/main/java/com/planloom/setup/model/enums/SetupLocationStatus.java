package com.planloom.setup.model.enums;

/**
 * 规划空间位置的检查状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupLocationStatus {
    /** 位置尚不存在或为空，可用于创建规划空间。 */
    EMPTY,
    /** 位置包含已初始化的规划空间。 */
    EXISTING_SPACE,
    /** 位置包含可供接续的中断初始化记录。 */
    INTERRUPTED_SETUP,
    /** 位置含有内容，但无法识别为规划空间或初始化记录。 */
    NOT_PLANNING_SPACE,
    /** 无法检查所选位置。 */
    INACCESSIBLE
}
