package com.planloom.integration.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * 可选的 AI 集成安装项。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum IntegrationKind {
    /** 项目级 MCP 注册。 */
    MCP,
    /** 两个主 Skill 的项目级链接。 */
    SKILL;

    @JsonCreator
    public static IntegrationKind fromValue(String value) {
        return valueOf(value);
    }
}
