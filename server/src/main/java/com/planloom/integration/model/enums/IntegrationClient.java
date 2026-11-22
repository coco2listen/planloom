package com.planloom.integration.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * 支持安装的 AI 客户端。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum IntegrationClient {
    /** Codex。 */
    CODEX,
    /** Claude Code。 */
    CLAUDE_CODE;

    @JsonCreator
    public static IntegrationClient fromValue(String value) {
        return valueOf(value);
    }
}
