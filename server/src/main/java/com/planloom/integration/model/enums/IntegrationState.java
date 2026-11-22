package com.planloom.integration.model.enums;

/**
 * 读取到的 MCP 注册或 Skill 安装状态。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum IntegrationState {
    /** 已安装。 */
    INSTALLED,
    /** 已写入项目，Codex 尚未信任该目录。 */
    WRITTEN_UNTRUSTED,
    /** 一部分 Skill 已安装。 */
    PARTIAL,
    /** 确认未安装。 */
    NOT_INSTALLED,
    /** 存在指向别处的同名项。 */
    CONFLICT,
    /** 无法确认。 */
    UNKNOWN
}
