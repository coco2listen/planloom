package com.planloom.settings.model.enums;

/**
 * 当前用户登录时会应用的启动方式。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum LaunchMode {
    /** 需要时手动启动。 */
    MANUAL,
    /** 登录时自动启动。 */
    LOGIN,
    /** 配置存在但无法解析或与已加载作业不符。 */
    UNRECOGNIZED,
    /** 无法确认实际配置。 */
    UNKNOWN
}
