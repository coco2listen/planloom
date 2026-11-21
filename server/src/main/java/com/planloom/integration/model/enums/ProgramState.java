package com.planloom.integration.model.enums;

/**
 * 已记录客户端程序路径的实际可用状态。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum ProgramState {
    /** 路径可执行。 */
    AVAILABLE,
    /** 未探测到程序。 */
    NOT_INSTALLED,
    /** 已记录路径失效。 */
    PATH_INVALID,
    /** 无法读取程序状态。 */
    UNKNOWN
}
