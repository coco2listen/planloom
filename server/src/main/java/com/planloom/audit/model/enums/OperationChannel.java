package com.planloom.audit.model.enums;

/**
 * 操作记录中的执行渠道。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum OperationChannel {
    /** 经本地 Web 页面发起。 */
    WEB,
    /** 经 MCP 调用发起。 */
    MCP,
    /** 由系统自动执行。 */
    SYSTEM
}
