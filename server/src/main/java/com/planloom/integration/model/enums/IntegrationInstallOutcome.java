package com.planloom.integration.model.enums;

/**
 * 每项安装的执行结果。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum IntegrationInstallOutcome {
    /** 本次安装成功。 */
    INSTALLED,
    /** 已确认原来就已安装。 */
    ALREADY_INSTALLED,
    /** 同名项冲突。 */
    CONFLICT,
    /** 安装明确失败。 */
    FAILED,
    /** 安装结果待核实。 */
    UNCONFIRMED
}
