package com.planloom.integration.model.enums;

/**
 * 每项安装失败的原因。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum IntegrationFailureCode {
    /** 客户端程序未安装。 */
    PROGRAM_NOT_INSTALLED,
    /** 已记录路径失效。 */
    PATH_INVALID,
    /** 程序执行失败。 */
    EXECUTION_FAILED,
    /** 安装超时。 */
    TIMEOUT,
    /** 读回确认未安装。 */
    VERIFICATION_FAILED
}
