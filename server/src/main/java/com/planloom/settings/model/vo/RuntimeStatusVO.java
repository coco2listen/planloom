package com.planloom.settings.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.settings.model.enums.LaunchMode;
import com.planloom.setup.model.enums.LocalPath;
import java.time.Instant;

/**
 * 响应 Web 请求的进程及下次登录应用的启动配置。
 *
 * @author silas
 * @since 2026-11-21
 */
public record RuntimeStatusVO(String processKind, long pid, String serviceUrl, Instant startedAt,
    @JsonInclude(JsonInclude.Include.ALWAYS) Instant lastNormalStopAt,
    @JsonInclude(JsonInclude.Include.ALWAYS) LastExitVO lastExit, LaunchMode launchMode,
    @JsonInclude(JsonInclude.Include.ALWAYS) LaunchModeIssueVO launchModeIssue, Instant checkedAt) {

    /** launchd 报告的最近退出状态。 */
    public record LastExitVO(String kind, Integer exitCode, String terminatingSignal) {
    }

    /** 需要恢复的启动配置及其位置。 */
    public record LaunchModeIssueVO(String kind, LocalPath configFile) {
    }
}
