package com.planloom.settings.model.dto;

import jakarta.validation.constraints.NotNull;

/**
 * 切换方式及用户确认时看到的启动方式。
 *
 * @author silas
 * @since 2026-11-21
 */
public record UpdateLaunchModeDTO(@NotNull Target mode, @NotNull Expected expectedMode) {

    /**
     * 可写入的启动方式。
     *
     * @author silas
     * @since 2026-11-21
     */
    public enum Target {
        /** 手动启动。 */
        MANUAL,
        /** 登录后自动启动。 */
        LOGIN
    }

    /**
     * 可用于确认切换或恢复的启动配置。
     *
     * @author silas
     * @since 2026-11-21
     */
    public enum Expected {
        /** 手动启动。 */
        MANUAL,
        /** 登录后自动启动。 */
        LOGIN,
        /** 用户明确确认恢复无法识别的配置。 */
        UNRECOGNIZED
    }
}
