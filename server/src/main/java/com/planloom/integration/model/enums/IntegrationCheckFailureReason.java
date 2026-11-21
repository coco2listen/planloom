package com.planloom.integration.model.enums;

/**
 * 无法读取真实配置的原因。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum IntegrationCheckFailureReason {
    /** 安装器不可用。 */
    INSTALLER_UNAVAILABLE,
    /** 客户端程序缺失或路径失效。 */
    PROGRAM_UNAVAILABLE,
    /** 检查超时。 */
    TIMEOUT,
    /** 程序执行失败。 */
    EXECUTION_FAILED,
    /** 无法解析程序输出。 */
    UNPARSEABLE_OUTPUT
}
