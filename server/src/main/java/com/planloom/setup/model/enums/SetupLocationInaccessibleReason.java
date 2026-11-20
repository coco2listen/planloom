package com.planloom.setup.model.enums;

/**
 * 规划空间位置不可访问的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupLocationInaccessibleReason {
    /** 缺少检查位置所需的访问权限。 */
    PERMISSION_DENIED,
    /** 目标或已有的上级路径不具备所需的目录结构。 */
    NOT_A_DIRECTORY,
    /** 检查位置时发生文件读写错误。 */
    IO_ERROR
}
